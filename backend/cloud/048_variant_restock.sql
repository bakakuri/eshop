BEGIN;
CREATE TABLE IF NOT EXISTS shop.storefront_variant_restock (
 account_id uuid NOT NULL REFERENCES shop.local_users(id) ON DELETE CASCADE,
 product_id text NOT NULL,
 variant_id bigint NOT NULL,
 options jsonb NOT NULL,
 label text NOT NULL,
 requested_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 notified_at timestamptz,
 read_at timestamptz,
 PRIMARY KEY(account_id,product_id,variant_id),
 FOREIGN KEY(variant_id,product_id) REFERENCES shop.variants(id,product_id) ON DELETE CASCADE
);
ALTER TABLE shop.storefront_variant_restock ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.storefront_variant_restock FROM PUBLIC,eshop_public_app;
CREATE INDEX IF NOT EXISTS storefront_variant_restock_pending ON shop.storefront_variant_restock(product_id,variant_id,account_id) WHERE notified_at IS NULL;

-- Only enabled, complete variant combinations from genuine public listings may be watched.
-- Availability mirrors the purchasing checks, including product inventory and per-option limits.
CREATE OR REPLACE FUNCTION shop.storefront_restock_variant_state(p_product text)
RETURNS TABLE(variant_id bigint, options jsonb, label text, available boolean)
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$
 SELECT v.id, v.options,
  left(coalesce((SELECT string_agg(g.label||': '||(v.options->>g.group_id),' · ' ORDER BY g.position,g.group_id)
      FROM shop.option_groups g WHERE g.product_id=p.id), (SELECT string_agg(x.val,' · ' ORDER BY x.key) FROM jsonb_each_text(v.options) x(key,val)), 'Variant'),220),
  i.on_hand>i.reserved AND coalesce(vi.on_hand>vi.reserved,false)
   AND NOT EXISTS (
     SELECT 1 FROM shop.option_values ov WHERE ov.product_id=p.id AND ov.value=v.options->>ov.group_id AND ov.stock_limit=0
   )
   AND NOT EXISTS (
     SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p.payload->'optionGroups')='array' THEN p.payload->'optionGroups' ELSE '[]'::jsonb END) g
     WHERE NOT coalesce((g->'values') ? (v.options->>(g->>'id')),false)
         OR coalesce((g->'unavailableValues') ? (v.options->>(g->>'id')),false)
         OR CASE WHEN jsonb_typeof(coalesce(g->'stockByValue',g->'stock',p.payload->'variantStock'->(g->>'id'))->(v.options->>(g->>'id')))='number'
                 THEN (coalesce(g->'stockByValue',g->'stock',p.payload->'variantStock'->(g->>'id'))->>(v.options->>(g->>'id')))::numeric<=0 ELSE false END
   )
 FROM shop.variants v JOIN shop.catalog_products p ON p.id=v.product_id
 JOIN shop.product_inventory i ON i.product_id=p.id
 LEFT JOIN shop.variant_inventory vi ON vi.variant_id=v.id AND vi.product_id=p.id
 WHERE v.product_id=p_product AND v.enabled AND coalesce(v.price,0) BETWEEN 0 AND 1000000
 AND shop.storefront_restockable(p_product)
 AND (SELECT count(*) FROM jsonb_object_keys(v.options))=(SELECT count(*) FROM shop.option_groups g WHERE g.product_id=p.id)
 AND NOT EXISTS (
  SELECT 1 FROM jsonb_each_text(v.options) x(key,val) WHERE NOT EXISTS(
   SELECT 1 FROM shop.option_values ov WHERE ov.product_id=p.id AND ov.group_id=x.key AND ov.value=x.val
  )
 )
$$;

CREATE OR REPLACE FUNCTION shop.storefront_restock_variant_choices(p_product text) RETURNS jsonb
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT coalesce(jsonb_agg(x),'[]'::jsonb) FROM (
   SELECT v.variant_id::text AS "variantId",v.label,v.available,
    CASE WHEN r.account_id IS NULL THEN NULL WHEN r.notified_at IS NULL THEN 'waiting' ELSE 'notified' END AS subscription
   FROM shop.storefront_restock_variant_state(p_product) v
   LEFT JOIN shop.storefront_variant_restock r ON r.account_id=shop.storefront_actor() AND r.product_id=p_product AND r.variant_id=v.variant_id AND r.options=v.options
     AND EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=r.account_id AND NOT u.blocked)
   WHERE NOT v.available OR r.account_id IS NOT NULL
   ORDER BY v.label,v.variant_id LIMIT 500
 ) x
$$;

CREATE OR REPLACE FUNCTION shop.storefront_restock_variant_change(p_product text,p_variant bigint,p_action text) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_actor(); chosen record;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=a AND NOT u.blocked) THEN RETURN 'unauthorized'; END IF;
 IF p_action='unsubscribe' THEN
  DELETE FROM shop.storefront_variant_restock WHERE account_id=a AND product_id=p_product AND variant_id=p_variant;
 ELSIF p_action='read' THEN
  UPDATE shop.storefront_variant_restock SET read_at=coalesce(read_at,statement_timestamp())
   WHERE account_id=a AND product_id=p_product AND variant_id=p_variant AND notified_at IS NOT NULL;
 ELSIF p_action='subscribe' THEN
  SELECT * INTO chosen FROM shop.storefront_restock_variant_state(p_product) WHERE variant_id=p_variant;
  IF NOT FOUND THEN RETURN 'unavailable'; END IF;
  IF chosen.available THEN RETURN 'already_available'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('eshop:restock-variant:'||a::text));
  IF (SELECT count(*) FROM shop.storefront_variant_restock WHERE account_id=a)>=100 AND
    NOT EXISTS (SELECT 1 FROM shop.storefront_variant_restock WHERE account_id=a AND product_id=p_product AND variant_id=p_variant) THEN RETURN 'subscription_limit'; END IF;
  INSERT INTO shop.storefront_variant_restock(account_id,product_id,variant_id,options,label)
  VALUES(a,p_product,p_variant,chosen.options,chosen.label)
  ON CONFLICT(account_id,product_id,variant_id) DO NOTHING;
 ELSE RETURN 'invalid';
 END IF;
 RETURN 'ok';
END $$;

CREATE OR REPLACE FUNCTION shop.storefront_queue_variant_restock(p_product text) RETURNS void
 LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM shop.storefront_variant_restock WHERE product_id=p_product AND notified_at IS NULL) THEN RETURN; END IF;
 WITH eligible AS MATERIALIZED(SELECT variant_id,options FROM shop.storefront_restock_variant_state(p_product) WHERE available),
 targets AS (
   SELECT r.account_id,r.variant_id FROM shop.storefront_variant_restock r JOIN eligible v USING(variant_id,options)
   WHERE r.product_id=p_product AND r.notified_at IS NULL
   ORDER BY r.variant_id,r.account_id LIMIT 250 FOR UPDATE OF r SKIP LOCKED
 )
 UPDATE shop.storefront_variant_restock r SET notified_at=statement_timestamp()
 FROM targets t WHERE r.product_id=p_product AND r.variant_id=t.variant_id AND r.account_id=t.account_id AND r.notified_at IS NULL;
END $$;

CREATE OR REPLACE FUNCTION shop.storefront_variant_stock_changed() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
BEGIN
 BEGIN
  IF TG_TABLE_NAME='catalog_products' THEN PERFORM shop.storefront_queue_variant_restock(NEW.id);
  ELSE PERFORM shop.storefront_queue_variant_restock(NEW.product_id); END IF;
 EXCEPTION WHEN OTHERS THEN
  -- Inventory writes still commit; the buyer inbox reconciles any missed notice.
  RAISE WARNING 'ShopEasy variant restock enqueue deferred (%).',SQLSTATE;
 END;
 RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS storefront_exact_restock_product ON shop.product_inventory;
CREATE CONSTRAINT TRIGGER storefront_exact_restock_product AFTER INSERT OR UPDATE ON shop.product_inventory
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION shop.storefront_variant_stock_changed();
DROP TRIGGER IF EXISTS storefront_exact_restock_variant_qty ON shop.variant_inventory;
CREATE CONSTRAINT TRIGGER storefront_exact_restock_variant_qty AFTER INSERT OR UPDATE ON shop.variant_inventory
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION shop.storefront_variant_stock_changed();
DROP TRIGGER IF EXISTS storefront_exact_restock_catalog ON shop.catalog_products;
CREATE CONSTRAINT TRIGGER storefront_exact_restock_catalog AFTER UPDATE ON shop.catalog_products
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION shop.storefront_variant_stock_changed();

CREATE OR REPLACE FUNCTION shop.storefront_variant_restock_inbox() RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_actor(); answer jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=a AND NOT u.blocked) THEN RETURN NULL; END IF;
 -- Reconcile commits racing an opt-in and category/store reactivations. Match the exact option fingerprint too.
 UPDATE shop.storefront_variant_restock r SET notified_at=statement_timestamp()
 WHERE r.account_id=a AND r.notified_at IS NULL AND EXISTS (
  SELECT 1 FROM shop.storefront_restock_variant_state(r.product_id) v WHERE v.variant_id=r.variant_id AND v.options=r.options AND v.available
 );
 WITH visible AS MATERIALIZED (
  SELECT r.*,left(coalesce(p.payload->>'title',p.payload->>'name',r.product_id),160) AS title
  FROM shop.storefront_variant_restock r JOIN shop.catalog_products p ON p.id=r.product_id
  WHERE r.account_id=a AND shop.storefront_restockable(r.product_id)
 )
 SELECT jsonb_build_object(
  'unread',(SELECT count(*) FROM visible WHERE notified_at IS NOT NULL AND read_at IS NULL),
  'notices',coalesce((SELECT jsonb_agg(row) FROM (
    SELECT r.product_id AS "productId",r.variant_id::text AS "variantId",r.title,r.label AS "variantLabel",
    r.notified_at AS "createdAt",r.read_at IS NOT NULL AS "read",EXISTS(
     SELECT 1 FROM shop.storefront_restock_variant_state(r.product_id) v WHERE v.variant_id=r.variant_id AND v.options=r.options AND v.available
    ) AS "availableNow"
    FROM visible r WHERE notified_at IS NOT NULL ORDER BY notified_at DESC,r.product_id,r.variant_id LIMIT 100
  ) row),'[]'::jsonb),
  'waiting',coalesce((SELECT jsonb_agg(row) FROM (
    SELECT r.product_id AS "productId",r.variant_id::text AS "variantId",r.title,r.label AS "variantLabel"
    FROM visible r WHERE notified_at IS NULL ORDER BY requested_at DESC,r.product_id,r.variant_id LIMIT 100
  ) row),'[]'::jsonb)
 ) INTO answer;
 RETURN answer;
END $$;

REVOKE ALL ON FUNCTION shop.storefront_restock_variant_state(text),shop.storefront_queue_variant_restock(text),shop.storefront_variant_stock_changed(),
 shop.storefront_restock_variant_choices(text),shop.storefront_restock_variant_change(text,bigint,text),shop.storefront_variant_restock_inbox() FROM PUBLIC,eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.storefront_restock_variant_choices(text),shop.storefront_restock_variant_change(text,bigint,text),shop.storefront_variant_restock_inbox() TO eshop_public_app;
COMMIT;
