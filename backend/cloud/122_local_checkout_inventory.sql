BEGIN;

-- Local order stock uses the same inventory rows as the existing sales flow.
-- Historical rehearsal orders and their holds are not migrated into physical stock.
CREATE TABLE shop.local_checkout_stock (
 order_id uuid NOT NULL REFERENCES shop.demo_commerce_orders(id) ON DELETE RESTRICT,
 stock_key text NOT NULL,
 product_id text NOT NULL,
 variant_id bigint,
 quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 1000),
 state text NOT NULL DEFAULT 'held' CHECK(state IN ('held','released','consumed')),
 updated_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
 PRIMARY KEY(order_id,stock_key)
);
ALTER TABLE shop.local_checkout_stock ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.local_checkout_stock FROM PUBLIC,eshop_public_app;
CREATE INDEX local_checkout_pending_expiry_idx ON shop.demo_commerce_orders(held_until,id)
 WHERE payment_status IN ('pending','processing') AND quote->>'inventoryMode'='physical-v1';

CREATE FUNCTION shop.local_checkout_inventory_insert() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE line record;
BEGIN
 IF pg_catalog.current_setting('eshop.local_checkout',true) IS DISTINCT FROM 'physical-v1' THEN
  RETURN NEW;
 END IF;
 IF NEW.payment_status<>'pending' OR NEW.fulfillment_status<>'unfulfilled'
   OR NEW.test_outcome<>'approve'
   OR EXISTS (SELECT 1 FROM pg_catalog.jsonb_to_recordset(NEW.quote->'items') AS x(id text,quantity int,"variantId" text)
     WHERE x.id !~ '^[a-z0-9][a-z0-9_-]{0,159}$' OR x.quantity NOT BETWEEN 1 AND 99
       OR (x."variantId" IS NOT NULL AND x."variantId" !~ '^[1-9][0-9]{0,17}$'))
 THEN RAISE EXCEPTION 'Invalid physical inventory request' USING ERRCODE='PT422'; END IF;
 NEW.quote:=NEW.quote||pg_catalog.jsonb_build_object('inventoryMode','physical-v1');
 RETURN NEW;
END $$;
CREATE TRIGGER local_checkout_inventory_marker BEFORE INSERT ON shop.demo_commerce_orders
 FOR EACH ROW EXECUTE FUNCTION shop.local_checkout_inventory_insert();

CREATE FUNCTION shop.local_checkout_inventory_reserve() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE line record;
BEGIN
 IF NEW.quote->>'inventoryMode' IS DISTINCT FROM 'physical-v1' THEN RETURN NEW; END IF;
 FOR line IN
  WITH items AS (SELECT id,quantity,"variantId"::bigint AS vid FROM
   pg_catalog.jsonb_to_recordset(NEW.quote->'items') AS x(id text,quantity int,"variantId" text))
  SELECT * FROM (
   SELECT 'product:'||id AS key, id AS product_id, NULL::bigint AS variant_id, sum(quantity)::int AS quantity
    FROM items GROUP BY id
   UNION ALL
   SELECT 'variant:'||vid::text AS key, id AS product_id, vid AS variant_id, sum(quantity)::int AS quantity
    FROM items WHERE vid IS NOT NULL GROUP BY id,vid
  ) AS stock ORDER BY key COLLATE pg_catalog."C"
 LOOP
  IF line.variant_id IS NULL THEN
   UPDATE shop.product_inventory i SET reserved=i.reserved+line.quantity,updated_at=pg_catalog.clock_timestamp()
    FROM shop.catalog_products p JOIN shop.product_details d ON d.product_id=p.id
    WHERE i.product_id=line.product_id AND p.id=i.product_id AND d.seller_id=NEW.store_id
     AND p.status='active' AND NOT d.is_demo AND i.verified AND i.on_hand-i.reserved>=line.quantity
     AND p.payload->>'testBatch' IS NULL
     AND p.payload->'catalogStarter' IS DISTINCT FROM 'true'::jsonb
     AND p.payload->'catalogRetired' IS DISTINCT FROM 'true'::jsonb
     AND p.title !~* '^\[(სატესტო|test|demo)\]';
  ELSE
   UPDATE shop.variant_inventory i SET reserved=i.reserved+line.quantity
    FROM shop.variants v WHERE i.variant_id=line.variant_id AND i.product_id=line.product_id
     AND v.id=i.variant_id AND v.enabled AND i.verified AND i.on_hand-i.reserved>=line.quantity;
  END IF;
  IF NOT FOUND THEN RAISE EXCEPTION 'Verified stock is unavailable' USING ERRCODE='PT421'; END IF;
  INSERT INTO shop.local_checkout_stock(order_id,stock_key,product_id,variant_id,quantity)
   VALUES(NEW.id,line.key,line.product_id,line.variant_id,line.quantity);
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER local_checkout_inventory_hold AFTER INSERT ON shop.demo_commerce_orders
 FOR EACH ROW EXECUTE FUNCTION shop.local_checkout_inventory_reserve();

-- Do not double-count these orders in the old, simulated stock-hold ledger.
CREATE FUNCTION shop.local_checkout_skip_legacy_hold() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM shop.demo_commerce_orders o WHERE o.id=NEW.order_id
   AND o.quote->>'inventoryMode'='physical-v1') THEN RETURN NULL; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER local_checkout_skip_legacy_hold BEFORE INSERT ON shop.demo_commerce_holds
 FOR EACH ROW EXECUTE FUNCTION shop.local_checkout_skip_legacy_hold();

CREATE FUNCTION shop.local_checkout_inventory_transition() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE line record; move_state text; removed int;
BEGIN
 IF OLD.quote->>'inventoryMode' IS DISTINCT FROM 'physical-v1' THEN RETURN NEW; END IF;
 IF NEW.quote IS DISTINCT FROM OLD.quote AND NOT (
   NOT (OLD.quote ? 'minDays') AND NOT (OLD.quote ? 'maxDays') AND
   (NEW.quote ? 'minDays') AND (NEW.quote ? 'maxDays') AND
   (NEW.quote-'minDays'-'maxDays')=OLD.quote
 ) THEN
  RAISE EXCEPTION 'Physical order snapshots are immutable' USING ERRCODE='PT422';
 END IF;
 IF OLD.fulfillment_status NOT IN ('shipped','delivered') AND NEW.fulfillment_status IN ('shipped','delivered') THEN
  move_state:='consumed';
 ELSIF OLD.fulfillment_status NOT IN ('shipped','delivered')
   AND NEW.payment_status IN ('expired','declined','refunded') AND OLD.payment_status<>NEW.payment_status THEN
  move_state:='released';
 ELSE RETURN NEW; END IF;
 FOR line IN SELECT * FROM shop.local_checkout_stock
  WHERE order_id=NEW.id AND state='held' ORDER BY stock_key COLLATE pg_catalog."C"
 LOOP
  removed:=CASE WHEN move_state='consumed' THEN line.quantity ELSE 0 END;
  IF line.variant_id IS NULL THEN
   UPDATE shop.product_inventory SET reserved=reserved-line.quantity,on_hand=on_hand-removed,
    updated_at=pg_catalog.clock_timestamp()
    WHERE product_id=line.product_id AND reserved>=line.quantity AND on_hand>=removed;
  ELSE
   UPDATE shop.variant_inventory SET reserved=reserved-line.quantity,on_hand=on_hand-removed
    WHERE variant_id=line.variant_id AND product_id=line.product_id AND reserved>=line.quantity AND on_hand>=removed;
  END IF;
  IF NOT FOUND THEN RAISE EXCEPTION 'Stock reservation needs reconciliation' USING ERRCODE='PT422'; END IF;
  UPDATE shop.local_checkout_stock SET state=move_state,updated_at=pg_catalog.clock_timestamp()
   WHERE order_id=line.order_id AND stock_key=line.stock_key AND state='held';
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER local_checkout_inventory_movement AFTER UPDATE OF payment_status,fulfillment_status,quote ON shop.demo_commerce_orders
 FOR EACH ROW EXECUTE FUNCTION shop.local_checkout_inventory_transition();

-- Approved lines cancelled before shipping release their remaining units only.
-- Refunds after dispatch never imply that an item physically came back.
CREATE FUNCTION shop.local_checkout_release_return_lines() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE order_row shop.demo_commerce_orders%ROWTYPE; line record;
BEGIN
 IF OLD.status<>'pending' OR NEW.status<>'approved' OR NEW.line_items IS NULL THEN RETURN NEW; END IF;
 SELECT * INTO order_row FROM shop.demo_commerce_orders WHERE id=NEW.order_id FOR UPDATE;
 IF order_row.quote->>'inventoryMode' IS DISTINCT FROM 'physical-v1'
 OR order_row.fulfillment_status IN ('shipped','delivered')
 OR order_row.payment_status<>'partially_refunded' THEN RETURN NEW; END IF;
 FOR line IN
  WITH selected AS (
   SELECT item.v->>'id' AS id,item.v->>'variantId' AS vid,(returned.v->>'quantity')::int AS quantity
    FROM pg_catalog.jsonb_array_elements(order_row.quote->'items') WITH ORDINALITY AS item(v,n)
    JOIN pg_catalog.jsonb_array_elements(NEW.line_items) AS returned(v) ON item.n=(returned.v->>'line')::int+1
  ), release_totals AS (
   SELECT 'product:'||id AS key,sum(quantity)::int AS quantity FROM selected GROUP BY id
   UNION ALL
   SELECT 'variant:'||vid AS key,sum(quantity)::int AS quantity FROM selected WHERE vid IS NOT NULL GROUP BY vid
  )
  SELECT held.stock_key,held.product_id,held.variant_id,held.quantity,rt.quantity AS release_quantity
   FROM release_totals rt JOIN shop.local_checkout_stock held ON held.order_id=NEW.order_id AND held.stock_key=rt.key
   WHERE held.state='held' ORDER BY held.stock_key COLLATE pg_catalog."C"
 LOOP
  IF line.release_quantity NOT BETWEEN 1 AND line.quantity THEN
   RAISE EXCEPTION 'Invalid physical return quantity' USING ERRCODE='PT422';
  END IF;
  IF line.variant_id IS NULL THEN
   UPDATE shop.product_inventory SET reserved=reserved-line.release_quantity,updated_at=pg_catalog.clock_timestamp()
    WHERE product_id=line.product_id AND reserved>=line.release_quantity;
  ELSE
   UPDATE shop.variant_inventory SET reserved=reserved-line.release_quantity
    WHERE variant_id=line.variant_id AND product_id=line.product_id AND reserved>=line.release_quantity;
  END IF;
  IF NOT FOUND THEN RAISE EXCEPTION 'Stock reservation needs reconciliation' USING ERRCODE='PT422'; END IF;
  UPDATE shop.local_checkout_stock SET
   state=CASE WHEN quantity=line.release_quantity THEN 'released' ELSE 'held' END,
   quantity=CASE WHEN quantity=line.release_quantity THEN quantity ELSE quantity-line.release_quantity END,
   updated_at=pg_catalog.clock_timestamp()
   WHERE order_id=NEW.order_id AND stock_key=line.stock_key;
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER local_checkout_return_lines AFTER UPDATE OF status ON shop.demo_commerce_returns
 FOR EACH ROW EXECUTE FUNCTION shop.local_checkout_release_return_lines();

-- Removing a listing/variant cannot discard someone else's physical hold.
CREATE FUNCTION shop.local_checkout_protect_inventory_delete() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE item_key text;
BEGIN
 item_key:=CASE TG_TABLE_NAME WHEN 'variant_inventory' THEN 'variant:'||(pg_catalog.to_jsonb(OLD)->>'variant_id')
  ELSE 'product:'||OLD.product_id END;
 IF EXISTS(SELECT 1 FROM shop.local_checkout_stock WHERE stock_key=item_key AND state='held') THEN
  RAISE EXCEPTION 'Reserved physical inventory cannot be deleted' USING ERRCODE='PT422';
 END IF;
 RETURN OLD;
END $$;
CREATE INDEX local_checkout_stock_held_idx ON shop.local_checkout_stock(stock_key) WHERE state='held';
CREATE TRIGGER local_checkout_protect_product_inventory BEFORE DELETE ON shop.product_inventory
 FOR EACH ROW EXECUTE FUNCTION shop.local_checkout_protect_inventory_delete();
CREATE TRIGGER local_checkout_protect_variant_inventory BEFORE DELETE ON shop.variant_inventory
 FOR EACH ROW EXECUTE FUNCTION shop.local_checkout_protect_inventory_delete();

-- Demand-driven expiry. Call separately so a rejected quote does not roll back expired holds.
CREATE FUNCTION shop.expire_local_checkout_inventory() RETURNS integer
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE affected int;
BEGIN
 WITH due AS (
  SELECT id FROM shop.demo_commerce_orders
   WHERE quote->>'inventoryMode'='physical-v1' AND payment_status IN ('pending','processing')
    AND held_until<=pg_catalog.clock_timestamp()
   ORDER BY held_until,id LIMIT 25 FOR UPDATE SKIP LOCKED
 ), expired AS (
  UPDATE shop.demo_commerce_orders o SET payment_status='expired',updated_at=pg_catalog.clock_timestamp()
    FROM due WHERE o.id=due.id RETURNING o.id
 )
 INSERT INTO shop.demo_commerce_events(order_id,kind,actor_role)
  SELECT id,'payment_expired','system' FROM expired;
 GET DIAGNOSTICS affected=ROW_COUNT;
 RETURN affected;
END $$;
REVOKE EXECUTE ON FUNCTION shop.local_checkout_inventory_insert(),shop.local_checkout_inventory_reserve(),
 shop.local_checkout_skip_legacy_hold(),shop.local_checkout_inventory_transition(),shop.local_checkout_release_return_lines(),shop.local_checkout_protect_inventory_delete(),shop.expire_local_checkout_inventory()
 FROM PUBLIC,eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.expire_local_checkout_inventory() TO eshop_public_app;
COMMIT;
