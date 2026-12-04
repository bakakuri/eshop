BEGIN;
-- Return only public level bands; private counts, history and seller targets stay in the database.
CREATE INDEX IF NOT EXISTS seller_stock_movements_public_peak
 ON shop.seller_stock_movements(product_id,variant_id,(greatest(from_stock,to_stock)) DESC)
 WHERE greatest(from_stock,to_stock) IS NOT NULL;

CREATE OR REPLACE FUNCTION shop.public_stock_levels(ids text[])
RETURNS TABLE(product_id text,variant_options jsonb,stock_level integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 WITH visible AS MATERIALIZED (
  SELECT i.product_id,i.on_hand,i.reserved,d.seller_id
  FROM (SELECT DISTINCT input.id FROM unnest(ids) AS input(id) LIMIT 150) requested
  JOIN shop.product_inventory i ON i.product_id=requested.id
  JOIN shop.product_details d ON d.product_id=i.product_id
  WHERE shop.storefront_public_product(i.product_id)
 ), stock AS (
  SELECT p.product_id,NULL::bigint AS variant_id,NULL::jsonb AS options,p.on_hand,p.reserved,p.seller_id
  FROM visible p
  UNION ALL
  SELECT p.product_id,v.id,v.options,i.on_hand,i.reserved,p.seller_id
  FROM visible p JOIN shop.variants v ON v.product_id=p.product_id AND v.enabled
   JOIN shop.variant_inventory i ON i.variant_id=v.id AND i.product_id=p.product_id
 ), basis AS (
  SELECT x.product_id,x.options,x.on_hand-x.reserved AS available,
   greatest(x.on_hand,root_history.peak,variant_history.peak,sq.target) AS peak
  FROM stock x LEFT JOIN LATERAL (
   SELECT greatest(m.from_stock,m.to_stock) AS peak
   FROM shop.seller_stock_movements m
   WHERE m.product_id=x.product_id AND m.store_id=x.seller_id AND m.variant_id IS NULL
     AND x.variant_id IS NULL AND greatest(m.from_stock,m.to_stock) IS NOT NULL
   ORDER BY greatest(m.from_stock,m.to_stock) DESC LIMIT 1
  ) root_history ON true
  LEFT JOIN LATERAL (
   SELECT greatest(m.from_stock,m.to_stock) AS peak
   FROM shop.seller_stock_movements m
   WHERE m.product_id=x.product_id AND m.store_id=x.seller_id AND m.variant_id=x.variant_id
     AND greatest(m.from_stock,m.to_stock) IS NOT NULL
   ORDER BY greatest(m.from_stock,m.to_stock) DESC LIMIT 1
  ) variant_history ON true
  LEFT JOIN shop.seller_restock_queue sq ON x.variant_id IS NULL AND sq.product_id=x.product_id AND sq.store_id=x.seller_id
 )
 SELECT b.product_id,b.options,CASE WHEN b.available<=0 THEN 0
  WHEN b.available::bigint*4>b.peak::bigint*3 THEN 4
  WHEN b.available::bigint*2>b.peak THEN 3
  WHEN b.available::bigint*4>b.peak THEN 2
  ELSE 1 END
 FROM basis b
$$;
REVOKE ALL ON FUNCTION shop.public_stock_levels(text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.public_stock_levels(text[]) TO eshop_public_app;
COMMIT;
