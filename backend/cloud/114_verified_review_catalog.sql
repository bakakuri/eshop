BEGIN;
SET LOCAL lock_timeout='5s';

-- One buyer may review every distinct product they actually received in a
-- single delivered group.  Preserve all reviews and the buyer/product limit.
ALTER TABLE shop.storefront_reviews DROP CONSTRAINT IF EXISTS storefront_reviews_thread_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS storefront_review_thread_product
 ON shop.storefront_reviews(thread_id,product_id);

CREATE OR REPLACE FUNCTION shop.storefront_delivery(p_product text,a uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$
 SELECT t.id FROM shop.purchase_chat_threads t
 WHERE t.buyer_id=a AND t.seller_id IS DISTINCT FROM a AND t.milestone='delivered'
 AND (t.product_id=p_product OR t.snapshot->'items' @> jsonb_build_array(jsonb_build_object('id',p_product)))
 AND EXISTS(SELECT 1 FROM shop.purchase_chat_messages m
  WHERE m.thread_id=t.id AND m.milestone='delivered' AND m.sender_id=a)
 ORDER BY t.milestone_at DESC NULLS LAST,t.id LIMIT 1
$$;
REVOKE ALL ON FUNCTION shop.storefront_delivery(text,uuid) FROM PUBLIC,eshop_public_app;

-- Expose only approved review averages and counts, never reviewer data.
CREATE OR REPLACE FUNCTION shop.storefront_catalog_ratings(ids text[])
RETURNS TABLE(product_id text,review_count int,rating numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT r.product_id,count(*)::int,round(avg(r.rating),1)
 FROM (SELECT DISTINCT input.id FROM unnest(ids) AS input(id) LIMIT 150) requested
 JOIN shop.storefront_reviews r ON r.product_id=requested.id AND r.status='approved'
 WHERE shop.storefront_public_product(r.product_id)
 GROUP BY r.product_id
$$;
REVOKE ALL ON FUNCTION shop.storefront_catalog_ratings(text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.storefront_catalog_ratings(text[]) TO eshop_public_app;
COMMIT;
