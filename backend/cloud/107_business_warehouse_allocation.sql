BEGIN;
CREATE TABLE shop.business_warehouse_allocation (
 store_id uuid NOT NULL REFERENCES shop.seller_stores(id),
 warehouse_id uuid NOT NULL REFERENCES shop.business_logistics_directory(id),
 product_id text NOT NULL REFERENCES shop.catalog_products(id) ON DELETE CASCADE,
 variant_key bigint NOT NULL CHECK(variant_key>=0),
 quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 100000000),
 updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 PRIMARY KEY(store_id,warehouse_id,product_id,variant_key)
);
CREATE INDEX business_warehouse_allocation_product ON shop.business_warehouse_allocation(store_id,product_id,variant_key);
ALTER TABLE shop.business_warehouse_allocation ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.business_warehouse_allocation FROM PUBLIC,eshop_public_app,eshop_owner_runtime;

CREATE FUNCTION shop.founder_warehouse_inventory(p_actor uuid,p_change jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE st uuid; wh uuid; product text; variant bigint; qty integer; expected integer;
 actual integer; parent_free integer; variant_free integer; other_product bigint; other_variant bigint;
 operation text:=p_change->>'action'; fragment text:=coalesce(p_change->>'search','');
BEGIN
 IF NOT coalesce(shop.storefront_founder(p_actor),false) THEN RETURN NULL; END IF;
 IF coalesce(operation,'') NOT IN ('inventory','allocate') OR char_length(fragment)>100 THEN
  RAISE EXCEPTION 'Invalid allocation action' USING ERRCODE='22023';
 END IF;
 st:=(p_change->>'storeId')::uuid;
 IF NOT EXISTS(SELECT 1 FROM shop.seller_stores WHERE id=st AND status='approved') THEN
  RETURN '{"error":"logistics_unavailable_store"}'::jsonb;
 END IF;
 IF operation='allocate' THEN
  wh:=(p_change->>'warehouseId')::uuid; product:=p_change->>'productId';
  variant:=coalesce((p_change->>'variantId')::bigint,0);
  qty:=(p_change->>'quantity')::integer; expected:=(p_change->>'expectedQuantity')::integer;
  IF product IS NULL OR product !~ '^[a-z0-9][a-z0-9_-]{0,159}$' OR variant<0 OR qty IS NULL OR expected IS NULL OR
     qty NOT BETWEEN 0 AND 100000000 OR expected NOT BETWEEN 0 AND 100000000 THEN
   RAISE EXCEPTION 'Invalid allocation quantity or product' USING ERRCODE='22023';
  END IF;
  -- Same lock order as purchase chat inventory: parent, then variant.
  SELECT i.on_hand-i.reserved INTO parent_free FROM shop.product_inventory i
  WHERE i.product_id=product FOR UPDATE;
  IF NOT FOUND THEN RETURN '{"error":"allocation_product_unavailable"}'::jsonb; END IF;
  IF NOT EXISTS(SELECT 1 FROM shop.product_details d WHERE d.product_id=product AND d.seller_id=st AND NOT d.is_demo) THEN
   RETURN '{"error":"allocation_product_unavailable"}'::jsonb;
  END IF;
  PERFORM 1 FROM shop.business_logistics_directory w
   WHERE w.id=wh AND w.store_id=st AND w.kind='warehouse' AND (w.enabled OR qty=0) FOR SHARE;
  IF NOT FOUND THEN RETURN '{"error":"allocation_warehouse_unavailable"}'::jsonb; END IF;

  SELECT a.quantity INTO actual FROM shop.business_warehouse_allocation a
   WHERE a.store_id=st AND a.warehouse_id=wh AND a.product_id=product AND a.variant_key=variant;
  actual:=coalesce(actual,0);
  IF actual<>expected THEN RETURN '{"error":"allocation_stale"}'::jsonb; END IF;
  IF qty>actual THEN
   IF variant=0 AND EXISTS(SELECT 1 FROM shop.variants v WHERE v.product_id=product AND v.enabled) THEN
    RETURN '{"error":"allocation_variant_required"}'::jsonb;
   END IF;
   IF variant<>0 THEN
    SELECT i.on_hand-i.reserved INTO variant_free FROM shop.variant_inventory i JOIN shop.variants v
      ON v.id=i.variant_id AND v.product_id=i.product_id AND v.enabled
     WHERE i.product_id=product AND i.variant_id=variant FOR UPDATE OF i;
    IF NOT FOUND THEN RETURN '{"error":"allocation_product_unavailable"}'::jsonb; END IF;
   END IF;
   SELECT coalesce(sum(a.quantity),0),coalesce(sum(a.quantity) FILTER (WHERE a.variant_key=variant),0)
    INTO other_product,other_variant FROM shop.business_warehouse_allocation a WHERE a.store_id=st AND a.product_id=product;
   IF other_product-actual+qty>parent_free OR (variant<>0 AND other_variant-actual+qty>variant_free) THEN
    RETURN '{"error":"allocation_stock_exceeded"}'::jsonb;
   END IF;
  END IF;

  IF qty=0 THEN
   DELETE FROM shop.business_warehouse_allocation a WHERE a.store_id=st AND a.warehouse_id=wh AND a.product_id=product AND a.variant_key=variant;
  ELSE
   INSERT INTO shop.business_warehouse_allocation(store_id,warehouse_id,product_id,variant_key,quantity)
    VALUES(st,wh,product,variant,qty)
    ON CONFLICT(store_id,warehouse_id,product_id,variant_key) DO UPDATE SET quantity=excluded.quantity,updated_at=clock_timestamp();
  END IF;
  IF actual<>qty THEN
   INSERT INTO shop.admin_audit(actor_id,action,target) VALUES (p_actor,'logistics.warehouse.allocation',left(product,160)||'|'||wh||'|'||variant||'|'||actual||'→'||qty);
  END IF;
 END IF;
 -- Current snapshots, not another source of saleable stock. Include existing allocations for disabled variants.
 RETURN jsonb_build_object('products',(SELECT coalesce(jsonb_agg(jsonb_build_object(
   'id',p.id,'title',p.title,'sku',p.sku,'available',p.free,'planned',p.planned,
   'variants',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',v.id::text,'options',v.options,'enabled',v.enabled,
       'available',i.on_hand-i.reserved,'planned',coalesce(a.planned,0)) ORDER BY v.id),'[]'::jsonb)
     FROM (SELECT * FROM shop.variants q WHERE q.product_id=p.id AND (q.enabled OR EXISTS(
       SELECT 1 FROM shop.business_warehouse_allocation al WHERE al.store_id=st AND al.product_id=p.id AND al.variant_key=q.id))
       ORDER BY q.id LIMIT 150) v
     LEFT JOIN shop.variant_inventory i ON i.variant_id=v.id AND i.product_id=v.product_id
     LEFT JOIN LATERAL (SELECT sum(al.quantity) AS planned FROM shop.business_warehouse_allocation al WHERE al.store_id=st AND al.product_id=p.id AND al.variant_key=v.id) a ON true),
   'allocations',(SELECT coalesce(jsonb_agg(jsonb_build_object('warehouseId',al.warehouse_id,
       'variantId',NULLIF(al.variant_key,0)::text,'quantity',al.quantity) ORDER BY al.warehouse_id,al.variant_key),'[]'::jsonb)
      FROM shop.business_warehouse_allocation al WHERE al.store_id=st AND al.product_id=p.id)
   ) ORDER BY p.title,p.id),'[]'::jsonb)
  FROM (
   SELECT cp.id,coalesce(nullif(cp.payload->>'title',''),cp.id) AS title,d.sku,i.on_hand-i.reserved AS free,
    coalesce((SELECT sum(al.quantity) FROM shop.business_warehouse_allocation al WHERE al.store_id=st AND al.product_id=cp.id),0) AS planned
   FROM shop.product_details d JOIN shop.catalog_products cp ON cp.id=d.product_id JOIN shop.product_inventory i ON i.product_id=cp.id
   WHERE d.seller_id=st AND NOT d.is_demo AND (fragment='' OR strpos(lower(coalesce(cp.payload->>'title','')),lower(fragment))>0 OR
    strpos(lower(coalesce(d.sku,'')),lower(fragment))>0 OR strpos(cp.id,lower(fragment))>0)
   ORDER BY (cp.id=product) DESC NULLS LAST,cp.payload->>'title',cp.id LIMIT 35
  ) p),'storeId',st);
END $$;
REVOKE ALL ON FUNCTION shop.founder_warehouse_inventory(uuid,jsonb) FROM PUBLIC,eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.founder_warehouse_inventory(uuid,jsonb) TO eshop_owner_runtime;
COMMIT;
