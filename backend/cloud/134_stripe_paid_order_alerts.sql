BEGIN;

CREATE OR REPLACE FUNCTION shop.demo_order_visible_notices(a uuid, f boolean, requested_event bigint DEFAULT NULL)
RETURNS TABLE(event_id bigint,order_id uuid,notice_role text,kind text,at timestamptz,is_read boolean)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$
 WITH visible AS (
  SELECT e.seq,e.order_id,e.kind,e.at,
   CASE
    WHEN e.kind='message' AND e.notice_author_id IS DISTINCT FROM a
     AND (e.notice_author_id IS NOT NULL OR NOT (
      (e.actor_role='buyer' AND o.buyer_id=a) OR (e.actor_role='seller' AND coalesce(s.owner_id=a,false)) OR (e.actor_role='admin' AND f)
     ))
     AND o.payment_status IN ('paid','partially_refunded','refunded')
      THEN CASE WHEN o.buyer_id=a THEN 'buyer' WHEN s.owner_id=a AND s.status='approved' THEN 'seller' WHEN f THEN 'admin' ELSE NULL END
    WHEN e.kind='payment_paid' AND s.owner_id=a AND s.status='approved'
      AND o.payment_status IN ('paid','partially_refunded','refunded') THEN 'seller'
    -- A Stripe payment reaches the founder as well as the owning shop.
    -- The purchase history and any historic local simulation keep their old ACL.
    WHEN e.kind='payment_paid' AND (o.buyer_id=a OR f)
      AND o.payment_status IN ('paid','partially_refunded','refunded')
      AND EXISTS(SELECT 1 FROM shop.stripe_order_items i
        JOIN shop.stripe_order_attempts t USING(checkout_id)
        WHERE i.order_id=o.id AND t.status='paid')
      THEN CASE WHEN o.buyer_id=a THEN 'buyer' ELSE 'admin' END
    WHEN e.kind IN ('fulfillment_shipped','fulfillment_delivered','return_approved','return_rejected','dispute_resolved')
      AND o.buyer_id=a THEN 'buyer'
    WHEN e.kind IN ('return_requested','dispute_opened') AND f THEN 'admin'
    ELSE NULL END AS notice_role
  FROM shop.demo_commerce_events e
  JOIN shop.demo_commerce_orders o ON o.id=e.order_id
  LEFT JOIN shop.seller_stores s ON s.id=o.store_id
  WHERE e.kind IN ('message','payment_paid','fulfillment_shipped','fulfillment_delivered','return_requested','return_approved','return_rejected','dispute_opened','dispute_resolved')
    AND (o.buyer_id=a OR s.owner_id=a AND s.status='approved' OR f)
    AND (requested_event IS NULL OR e.seq=requested_event)
    AND e.at>=statement_timestamp()-interval '90 days'
 )
 SELECT v.seq,v.order_id,v.notice_role,v.kind,v.at,r.event_id IS NOT NULL
 FROM visible v LEFT JOIN shop.demo_order_notice_reads r ON r.event_id=v.seq AND r.actor_id=a WHERE v.notice_role IS NOT NULL;
$$;
REVOKE ALL ON FUNCTION shop.demo_order_visible_notices(uuid,boolean,bigint) FROM PUBLIC,eshop_public_app;

-- Delivery recorded by staff is not acceptance by a Stripe buyer.
CREATE OR REPLACE FUNCTION shop.demo_seller_settlement_status(o shop.demo_commerce_orders) RETURNS jsonb
LANGUAGE sql STABLE SET search_path=''
AS $$
 WITH f AS (
  SELECT greatest(0,(o.quote->>'subtotalMinor')::int-(o.quote->>'discountMinor')::int
    -(o.quote->>'creditMinor')::int-greatest(0,o.refunded_minor-coalesce((
     SELECT sum(r.shipping_refund_minor) FROM shop.demo_commerce_returns r WHERE r.order_id=o.id AND r.status='approved'
    ),0))-o.demo_fee_minor)::int AS due,
   EXISTS (SELECT 1 FROM shop.demo_commerce_disputes d WHERE d.order_id=o.id AND d.status='open') AS disputed,
   EXISTS (SELECT 1 FROM shop.demo_commerce_returns r WHERE r.order_id=o.id AND r.status='pending') AS pending_return,
   EXISTS (SELECT 1 FROM shop.demo_commerce_events e WHERE e.order_id=o.id AND
    ((e.actor_role='buyer' AND e.kind='receipt_confirmed')
      OR (NOT EXISTS(SELECT 1 FROM shop.stripe_order_items i WHERE i.order_id=o.id)
          AND e.kind='fulfillment_delivered'
          AND (e.actor_role='buyer' OR (o.quote->>'inventoryMode' IS DISTINCT FROM 'physical-v1' AND e.actor_role='admin'))))) AS verified,
   s.released_minor, s.released_at
  FROM (VALUES (1)) AS one(n)
  LEFT JOIN shop.demo_seller_settlements s ON s.order_id=o.id
 ), status AS (
  SELECT *,CASE WHEN released_minor IS NOT NULL AND disputed THEN 'post_payout_dispute'
   WHEN released_minor IS NOT NULL AND due<released_minor THEN 'adjustment_due'
   WHEN released_minor IS NOT NULL THEN 'released'
   WHEN o.payment_status='refunded' THEN 'refunded'
   WHEN o.payment_status NOT IN ('paid','partially_refunded') THEN 'unfunded'
   WHEN disputed THEN 'dispute_hold'
   WHEN pending_return THEN 'return_hold'
   WHEN o.fulfillment_status<>'delivered' OR NOT verified THEN 'awaiting_delivery'
   WHEN due=0 THEN 'nothing_due' ELSE 'ready' END AS state FROM f
 )
 SELECT jsonb_build_object('status',state,
   'sellerMinor',CASE WHEN o.payment_status IN ('paid','partially_refunded') THEN due ELSE 0 END,
   'releasedMinor',coalesce(released_minor,0),'releasedAt',released_at,
   'adjustmentMinor',greatest(0,coalesce(released_minor,0)-CASE WHEN o.payment_status='refunded' THEN 0 ELSE due END),
   'canConfirmReceipt',o.fulfillment_status='delivered' AND NOT verified
      AND o.payment_status IN ('paid','partially_refunded'))
 FROM status
$$;
REVOKE ALL ON FUNCTION shop.demo_seller_settlement_status(shop.demo_commerce_orders) FROM PUBLIC,eshop_public_app;

COMMIT;
