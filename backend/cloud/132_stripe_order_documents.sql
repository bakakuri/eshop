BEGIN;

-- No payment method details, customer contact data, case notes or provider
-- identifiers leave the database. A seller/administrator cannot view another
-- buyer's statement, even if they can manage the underlying order.
CREATE FUNCTION shop.stripe_order_document(p_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 WITH attempt AS (
  SELECT x.checkout_id,x.buyer_id,x.amount_minor,x.currency,x.checkout_id=p_id AS all_orders
  FROM shop.stripe_order_attempts x
  WHERE x.provider_mode='sandbox' AND x.status='paid'
   AND x.buyer_id=shop.storefront_actor()
   AND EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=x.buyer_id AND NOT u.blocked)
   AND (x.checkout_id=p_id OR EXISTS (SELECT 1 FROM shop.stripe_order_items m WHERE m.order_id=p_id AND m.checkout_id=x.checkout_id))
 ), selected AS (
  SELECT a.all_orders,a.currency,a.amount_minor,o.id,o.quote,o.payment_status,o.refunded_minor,
    pay.delta AS captured,pay.created_at AS paid_at,coalesce(ref.total,0) AS refunded
  FROM attempt a
  JOIN shop.stripe_order_items m USING(checkout_id)
  JOIN shop.demo_commerce_orders o ON o.id=m.order_id AND o.buyer_id=a.buyer_id
  LEFT JOIN shop.demo_commerce_ledger pay ON pay.order_id=o.id AND pay.kind='capture' AND pay.source='stripe_checkout'
  LEFT JOIN LATERAL (
   SELECT sum(j.amount_minor)::integer AS total
   FROM shop.stripe_refund_jobs j
   JOIN shop.demo_commerce_ledger l ON l.order_id=j.order_id AND l.kind='refund'
    AND l.source=j.provider_id AND l.delta=-j.amount_minor
   WHERE j.order_id=o.id AND j.status='succeeded'
  ) ref ON true
  WHERE a.all_orders OR o.id=p_id
 ), record AS (
  SELECT count(*) n,bool_or(all_orders) whole,max(currency) currency,max(amount_minor) attempt_total,
   sum(captured) captured,sum(refunded) refunded,min(paid_at) paid_at,
   bool_and(CASE WHEN captured IS NULL OR captured<1 OR currency IS DISTINCT FROM 'GEL' OR quote->>'currency' IS DISTINCT FROM currency
     OR payment_status NOT IN ('paid','partially_refunded','refunded') OR refunded<0 OR refunded>captured OR refunded<>refunded_minor OR
     coalesce(quote->>'totalMinor','')!~'^[1-9][0-9]{0,7}$'
     THEN false ELSE captured=(quote->>'totalMinor')::integer END) verified
  FROM selected
 )
 SELECT jsonb_build_object('id',p_id,'mode','sandbox','scope',CASE WHEN whole THEN 'checkout' ELSE 'order' END,
    'currency',r.currency,'paidAt',r.paid_at,'capturedMinor',r.captured,'refundedMinor',r.refunded,
    'orders',(SELECT jsonb_agg(jsonb_build_object('capturedMinor',o.captured,'refundedMinor',o.refunded,
      'items',(SELECT jsonb_agg(jsonb_build_object('title',left(t.j->>'title',200),'quantity',t.j->'quantity',
        'unitMinor',t.j->'unitMinor') ORDER BY t.i)
      FROM jsonb_array_elements(o.quote->'items') WITH ORDINALITY AS t(j,i))) ORDER BY o.id) FROM selected o))
 FROM record r
 WHERE r.n BETWEEN 1 AND 10 AND r.verified AND r.captured BETWEEN 1 AND r.attempt_total
  AND (NOT r.whole OR r.captured=r.attempt_total)
  AND r.n=
   CASE WHEN r.whole THEN (SELECT count(*) FROM shop.stripe_order_items m JOIN attempt a USING(checkout_id)) ELSE 1 END;
$$;
REVOKE ALL ON FUNCTION shop.stripe_order_document(uuid) FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
GRANT EXECUTE ON FUNCTION shop.stripe_order_document(uuid) TO eshop_public_app;
COMMIT;
