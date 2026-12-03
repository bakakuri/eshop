-- Public seller trust: only aggregate data; neither the web role nor API gets a private row grant.
CREATE INDEX IF NOT EXISTS purchase_chat_trust_created
 ON shop.purchase_chat_threads(store_id,created_at DESC,id);
CREATE INDEX IF NOT EXISTS purchase_chat_trust_delivered
 ON shop.purchase_chat_threads(store_id,milestone_at DESC,id) WHERE milestone='delivered';

CREATE OR REPLACE FUNCTION shop.storefront_seller_trust(p_product text) RETURNS jsonb
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 WITH target AS MATERIALIZED (
  SELECT s.id,s.owner_id FROM shop.catalog_products p
  JOIN shop.product_details d ON d.product_id=p.id
  JOIN shop.seller_stores s ON s.id=d.seller_id
  JOIN shop.local_users u ON u.id=s.owner_id
  WHERE p.id=p_product AND s.status='approved' AND NOT u.blocked
    AND (u.role IN ('customer','catalog_manager','order_manager') OR (u.role='admin' AND u.is_founder))
    AND shop.storefront_public_product(p.id)
    AND NOT (p.payload ? 'testBatch')
    AND left(lower(btrim(coalesce(p.payload->>'title',p.payload->>'name',''))),9)<>'[სატესტო]'
 ), recent AS MATERIALIZED (
  SELECT t.id,t.buyer_id,t.seller_id,t.product_id
  FROM target s JOIN shop.purchase_chat_threads t ON t.store_id=s.id AND t.seller_id=s.owner_id
  WHERE t.created_at>=statement_timestamp()-interval '90 days'
    AND t.buyer_id<>t.seller_id
    AND left(lower(btrim(coalesce(t.snapshot->>'title',''))),9)<>'[სატესტო]'
  ORDER BY t.created_at DESC,t.id LIMIT 500
 ), response_times AS (
  SELECT t.buyer_id,extract(epoch from (seller_reply.created_at-buyer_message.created_at)) AS seconds
  FROM recent t JOIN shop.catalog_products p ON p.id=t.product_id
  JOIN shop.product_details d ON d.product_id=p.id AND NOT d.is_demo
  JOIN LATERAL (
    SELECT m.id,m.created_at FROM shop.purchase_chat_messages m
    WHERE m.thread_id=t.id AND m.sender_id=t.buyer_id AND m.milestone IS NULL AND m.commerce_event IS NULL
    ORDER BY m.id LIMIT 1
  ) buyer_message ON true
  JOIN LATERAL (
    SELECT m.created_at FROM shop.purchase_chat_messages m
    WHERE m.thread_id=t.id AND m.sender_id=t.seller_id AND m.milestone IS NULL AND m.commerce_event IS NULL
      AND m.id>buyer_message.id AND m.created_at>=buyer_message.created_at
    ORDER BY m.id LIMIT 1
  ) seller_reply ON true
  WHERE p.payload->'demo' IS DISTINCT FROM 'true'::jsonb AND NOT(p.payload ? 'testBatch')
    AND left(lower(btrim(coalesce(p.payload->>'title',p.payload->>'name',''))),9)<>'[სატესტო]'
 ), completed AS (
  SELECT t.buyer_id
  FROM target s JOIN shop.purchase_chat_threads t ON t.store_id=s.id AND t.seller_id=s.owner_id
  JOIN shop.purchase_chat_commerce c ON c.thread_id=t.id
  JOIN shop.product_details d ON d.product_id=t.product_id AND d.seller_id=s.id
  JOIN shop.catalog_products p ON p.id=d.product_id
  WHERE t.milestone='delivered' AND t.milestone_at>=statement_timestamp()-interval '90 days'
    AND c.hold_state='committed' AND jsonb_typeof(c.quote)='object' AND jsonb_typeof(c.shipment)='object'
    AND (c.cancellation IS NULL OR c.cancellation->>'status'='rejected')
    AND (c.return_request IS NULL OR c.return_request->>'status'='rejected')
    AND t.buyer_id<>t.seller_id AND t.buyer_id<>t.founder_id
    AND shop.storefront_public_product(p.id)
    AND NOT (p.payload ? 'testBatch')
    AND left(lower(btrim(coalesce(p.payload->>'title',p.payload->>'name',''))),9)<>'[სატესტო]'
    AND left(lower(btrim(coalesce(t.snapshot->>'title',''))),9)<>'[სატესტო]'
    AND EXISTS (
      SELECT 1 FROM shop.purchase_chat_messages m
      WHERE m.thread_id=t.id AND m.sender_id=t.buyer_id AND m.milestone='delivered'
    )
 ) SELECT jsonb_build_object(
   'approved', true,
   'identityVerified', NULL,
   'completedOrders', NULL,
   'buyerConfirmedDeliveries',(SELECT CASE WHEN count(DISTINCT buyer_id)>=5 THEN count(*) END FROM completed),
   'averageFirstReplyMinutes',(SELECT CASE WHEN count(DISTINCT buyer_id)>=5 THEN round(avg(seconds)/300)::integer*5 END FROM response_times),
   'windowDays',90
 ) FROM target
$$;
REVOKE ALL ON FUNCTION shop.storefront_seller_trust(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.storefront_seller_trust(text) TO eshop_public_app;
