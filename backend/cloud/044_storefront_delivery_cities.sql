-- Only public, active shipping destinations in the listed product's currency.
-- Keep unlisted/suspended storefronts and disabled categories unavailable.
CREATE OR REPLACE FUNCTION shop.store_city_delivery_destinations(p_product text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT jsonb_build_object('cities',coalesce(jsonb_agg(jsonb_build_object('country',q.country,'city',q.city)
   ORDER BY (q.country='GE') DESC,q.country,q.city),'[]'::jsonb))
 FROM (
  SELECT r.country,min(r.city) AS city
  FROM shop.catalog_products p JOIN shop.product_details d ON d.product_id=p.id
  JOIN shop.seller_stores s ON s.id=d.seller_id AND s.status='approved'
  JOIN shop.store_city_delivery_rates r ON r.store_id=s.id AND r.currency=p.currency AND r.enabled
  WHERE p.id=p_product AND p.status='active' AND NOT d.is_demo AND p.payload->'demo' IS DISTINCT FROM 'true'::jsonb
  AND EXISTS(WITH RECURSIVE a AS (
   SELECT id,parent_id,enabled FROM shop.categories WHERE id=d.category_id
   UNION SELECT c.id,c.parent_id,c.enabled FROM shop.categories c JOIN a ON a.parent_id=c.id)
   SELECT 1 FROM a WHERE parent_id IS NULL AND NOT EXISTS(SELECT 1 FROM a WHERE NOT enabled))
  GROUP BY r.country,r.city_key ORDER BY (r.country='GE') DESC,r.country,min(r.city)
  LIMIT 200
 ) q
$$;
REVOKE ALL ON FUNCTION shop.store_city_delivery_destinations(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.store_city_delivery_destinations(text) TO eshop_public_app;
