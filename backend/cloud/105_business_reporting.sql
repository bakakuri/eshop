BEGIN;
CREATE INDEX IF NOT EXISTS purchase_chat_message_reporting_day
 ON shop.purchase_chat_messages(created_at,thread_id)
 WHERE milestone IN ('paid','shipped','delivered');
CREATE INDEX IF NOT EXISTS purchase_chat_proposal_reporting_day
 ON shop.purchase_chat_proposals(buyer_confirmed_at,thread_id)
 WHERE buyer_confirmed_at IS NOT NULL;

CREATE OR REPLACE FUNCTION shop.business_reporting(p_actor uuid,p_days integer)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE
 v_end date:=(statement_timestamp() AT TIME ZONE 'UTC')::date;
 v_start date;
BEGIN
 IF NOT shop.storefront_founder(p_actor) OR p_days IS NULL OR p_days NOT IN (7,14,30,90) THEN RETURN NULL; END IF;
 v_start:=v_end-(p_days-1);
 RETURN (
 WITH limits AS (
  SELECT v_start::timestamp AT TIME ZONE 'UTC' lo,(v_end+1)::timestamp AT TIME ZONE 'UTC' hi
 ), source_events AS MATERIALIZED (
  SELECT t.id thread_id,'opened'::text event,t.created_at happened
   FROM shop.purchase_chat_threads t,limits z WHERE t.created_at>=z.lo AND t.created_at<z.hi
  UNION ALL
  SELECT p.thread_id,'confirmed',p.buyer_confirmed_at
   FROM shop.purchase_chat_proposals p,limits z WHERE p.buyer_confirmed_at>=z.lo AND p.buyer_confirmed_at<z.hi
  UNION ALL
  SELECT m.thread_id,m.milestone,m.created_at FROM shop.purchase_chat_messages m,limits z
   WHERE m.milestone IN ('paid','shipped','delivered') AND m.created_at>=z.lo AND m.created_at<z.hi
 ), relevant AS MATERIALIZED (
  SELECT t.id FROM (SELECT DISTINCT thread_id FROM source_events) e
  JOIN shop.purchase_chat_threads t ON t.id=e.thread_id
  LEFT JOIN shop.catalog_products p ON p.id=t.product_id
  WHERE t.buyer_id<>t.seller_id AND t.buyer_id<>t.founder_id
   AND NOT coalesce(p.payload?'testBatch',false)
   AND strpos(lower(btrim(coalesce(t.snapshot->>'title',''))),'[სატესტო]')<>1
   AND NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(t.snapshot->'items')='array'
    THEN t.snapshot->'items' ELSE '[]'::jsonb END) i
    LEFT JOIN shop.catalog_products ip ON ip.id=i->>'id'
    WHERE coalesce(ip.payload?'testBatch',false) OR strpos(lower(btrim(coalesce(i->>'title',''))),'[სატესტო]')=1
   )
 ), events AS MATERIALIZED (
  SELECT e.thread_id,e.event,(e.happened AT TIME ZONE 'UTC')::date AS event_day FROM source_events e JOIN relevant r ON r.id=e.thread_id
 ), tally AS (
  SELECT event_day,count(*) FILTER(WHERE event='opened') opened,count(*) FILTER(WHERE event='confirmed') confirmed,
   count(*) FILTER(WHERE event='paid') paid,count(*) FILTER(WHERE event='shipped') shipped,
   count(*) FILTER(WHERE event='delivered') delivered FROM events GROUP BY event_day
 ), paid_orders AS (
  SELECT c.quote->>'currency' currency,CASE WHEN jsonb_typeof(c.quote->'total')='number' THEN (c.quote->>'total')::numeric END amount
  FROM events e LEFT JOIN shop.purchase_chat_commerce c ON c.thread_id=e.thread_id WHERE e.event='paid'
 ), amounts AS (
  SELECT currency,count(*) orders,sum(amount)::text amount FROM paid_orders
  WHERE currency IN ('GEL','EUR','GBP','USD') AND amount>=0 GROUP BY currency
 ), campaign AS (
  SELECT sum(g.opens) opens,sum(g.chats) chats FROM shop.growth_campaign_daily g WHERE g.day BETWEEN v_start AND v_end
 ), catalog AS (
  SELECT d.root_id,c.title,count(*) listings,count(*) FILTER(WHERE i.on_hand-i.reserved=0) "outOfStock"
  FROM shop.catalog_products p JOIN shop.product_details d ON d.product_id=p.id
  JOIN shop.product_inventory i ON i.product_id=p.id JOIN shop.categories c ON c.id=d.root_id
  WHERE p.status='active' AND NOT (p.payload?'testBatch') AND strpos(lower(btrim(p.title)),'[სატესტო]')<>1
   AND shop.storefront_public_product(p.id)
  GROUP BY d.root_id,c.title
 ) SELECT jsonb_build_object(
   'from',v_start,'through',v_end,'timezone','UTC',
   'daily',(SELECT jsonb_agg(jsonb_build_object('day',g.day::date,'opened',coalesce(t.opened,0),
    'confirmed',coalesce(t.confirmed,0),'paid',coalesce(t.paid,0),'shipped',coalesce(t.shipped,0),
    'delivered',coalesce(t.delivered,0)) ORDER BY g.day)
    FROM generate_series(v_start::timestamp,v_end::timestamp,interval '1 day') g(day)
    LEFT JOIN tally t ON t.event_day=g.day::date),
   'amounts',coalesce((SELECT jsonb_agg(to_jsonb(a) ORDER BY CASE WHEN a.currency='GEL' THEN 0 ELSE 1 END,a.currency) FROM amounts a),'[]'::jsonb),
   'paymentsWithoutTotal',(SELECT (SELECT count(*) FROM paid_orders)-coalesce((SELECT sum(a.orders) FROM amounts a),0)),
   'campaign',(SELECT jsonb_build_object('opens',coalesce(c.opens,0),'chats',coalesce(c.chats,0)) FROM campaign c),
   'catalog',coalesce((SELECT jsonb_agg(to_jsonb(h)-'root_id' ORDER BY h.listings DESC,h.title) FROM catalog h),'[]'::jsonb)
  )
 );
END $$;
REVOKE ALL ON FUNCTION shop.business_reporting(uuid,integer) FROM PUBLIC,eshop_public_app,eshop_owner_runtime,eshop_app;
GRANT EXECUTE ON FUNCTION shop.business_reporting(uuid,integer) TO eshop_owner_runtime;
COMMIT;
