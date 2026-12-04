BEGIN;
CREATE FUNCTION shop.catalog_pickup_stores(p_stores uuid[]) RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT coalesce(array_agg(DISTINCT s.store_id), '{}'::uuid[])
 FROM shop.purchase_pickup_slots s JOIN shop.seller_stores store ON store.id=s.store_id
 WHERE store.status='approved' AND NOT EXISTS (SELECT 1 FROM shop.seller_order_pauses pause WHERE pause.store_id=s.store_id) AND s.store_id=ANY(p_stores) AND s.enabled
  AND s.starts_at>statement_timestamp()
  AND NOT EXISTS (SELECT 1 FROM shop.purchase_pickup_bookings b WHERE b.slot_id=s.id AND b.status IN ('pending','confirmed'))
$$;
REVOKE ALL ON FUNCTION shop.catalog_pickup_stores(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.catalog_pickup_stores(uuid[]) TO eshop_public_app;
CREATE INDEX storefront_reviews_photo_listing ON shop.storefront_reviews(product_id,created_at DESC,id)
 WHERE status='approved' AND photo IS NOT NULL;
CREATE FUNCTION shop.catalog_photo_reviews(p_product text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT CASE WHEN shop.storefront_public_product(p_product) THEN
  coalesce((SELECT jsonb_agg(r) FROM (
   SELECT id,rating,body AS text,true AS "hasPhoto",created_at AS "createdAt"
   FROM shop.storefront_reviews WHERE product_id=p_product AND status='approved' AND photo IS NOT NULL
   ORDER BY created_at DESC,id LIMIT 20
  ) r),'[]'::jsonb) ELSE NULL END
$$;
REVOKE ALL ON FUNCTION shop.catalog_photo_reviews(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.catalog_photo_reviews(text) TO eshop_public_app;
COMMIT;
