BEGIN;

-- Freeze the agreed shop rate when an order is attached to Stripe. Rates may
-- change later; preexisting orders intentionally remain unknown, not backfilled.
ALTER TABLE shop.stripe_order_items ADD COLUMN seller_commission_bps integer
 CHECK (seller_commission_bps BETWEEN 0 AND 10000);
CREATE FUNCTION shop.stripe_snapshot_seller_commission() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
BEGIN
 SELECT s.commission_bps INTO NEW.seller_commission_bps
 FROM shop.demo_commerce_orders o JOIN shop.seller_stores s ON s.id=o.store_id AND s.status='approved'
 WHERE o.id=NEW.order_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'No approved shop for Stripe commission' USING ERRCODE='PT427'; END IF;
 RETURN NEW;
END
$$;
CREATE TRIGGER stripe_snapshot_seller_commission BEFORE INSERT ON shop.stripe_order_items
 FOR EACH ROW EXECUTE FUNCTION shop.stripe_snapshot_seller_commission();
REVOKE ALL ON FUNCTION shop.stripe_snapshot_seller_commission() FROM PUBLIC,eshop_public_app,eshop_owner_runtime;

-- Separate provider-scoped reporting. The ledger contains both legacy and Stripe
-- records: only Stripe-linked captures and verified provider refunds count here.
-- This function cannot initiate refunds, ledger entries, balances or payments.
CREATE FUNCTION shop.stripe_order_finance(p_mode text,p_view text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE
 a uuid:=shop.storefront_actor();
 report jsonb;
BEGIN
 IF p_mode IS NULL OR p_mode NOT IN ('sandbox','live') OR p_view IS NULL OR p_view NOT IN ('buyer','seller','admin') THEN
  RETURN jsonb_build_object('error','invalid');
 END IF;
 IF a IS NULL OR NOT EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=a AND NOT u.blocked) THEN
  RETURN jsonb_build_object('error','unauthorized');
 END IF;
 IF (p_view='admin' AND NOT shop.storefront_founder(a))
  OR (p_view='seller' AND NOT EXISTS(SELECT 1 FROM shop.seller_stores s WHERE s.owner_id=a AND s.status='approved')) THEN
  RETURN jsonb_build_object('error','forbidden');
 END IF;
 WITH eligible AS MATERIALIZED (
  SELECT o.*,x.checkout_id,i.seller_commission_bps,c.delta::bigint AS capture
  FROM shop.stripe_order_attempts x
  JOIN shop.stripe_order_items i USING(checkout_id)
  JOIN shop.demo_commerce_orders o ON o.id=i.order_id
  JOIN shop.demo_commerce_ledger c ON c.order_id=o.id AND c.kind='capture' AND c.source='stripe_checkout'
  WHERE x.provider_mode=p_mode AND x.currency='GEL' AND x.status='paid'
   AND x.payment_intent_id IS NOT NULL AND c.delta>0
   AND (p_view='admin' OR (p_view='buyer' AND o.buyer_id=a)
    OR (p_view='seller' AND EXISTS(SELECT 1 FROM shop.seller_stores s WHERE s.id=o.store_id AND s.owner_id=a AND s.status='approved')))
 ), totals AS (
  SELECT o.capture,refunds.confirmed,refunds.pending,refunds.refund_count,o.seller_commission_bps,
   CASE WHEN p_view<>'buyer' AND o.seller_commission_bps IS NOT NULL AND o.fulfillment_status='delivered' AND o.payment_status IN ('paid','partially_refunded')
    AND EXISTS (SELECT 1 FROM shop.demo_commerce_events e WHERE e.order_id=o.id AND e.kind='receipt_confirmed' AND e.actor_role='buyer')
    AND NOT EXISTS (SELECT 1 FROM shop.demo_seller_settlements d WHERE d.order_id=o.id)
    AND NOT EXISTS (SELECT 1 FROM shop.demo_commerce_disputes d WHERE d.order_id=o.id AND d.status='open')
    AND NOT EXISTS (SELECT 1 FROM shop.demo_commerce_returns d WHERE d.order_id=o.id AND d.status='pending')
    AND NOT EXISTS (SELECT 1 FROM shop.stripe_card_disputes d WHERE d.checkout_id=o.checkout_id AND d.status NOT IN ('warning_closed','won','prevented'))
    AND refunds.pending=0
   THEN least(o.capture-refunds.confirmed,net.base_minor-net.base_minor*o.seller_commission_bps/10000)
   ELSE 0 END AS seller_due
  FROM eligible o
  CROSS JOIN LATERAL (
   SELECT coalesce(sum(j.amount_minor) FILTER(WHERE l.seq IS NOT NULL),0) AS confirmed,
    coalesce(sum(j.amount_minor) FILTER(WHERE j.status IN ('queued','pending','requires_action')),0) AS pending,
    count(*) FILTER(WHERE l.seq IS NOT NULL) AS refund_count,
    coalesce(sum(least(j.amount_minor,coalesce(r.shipping_refund_minor,0)))
      FILTER(WHERE l.seq IS NOT NULL AND r.status='approved'),0) AS shipping
   FROM shop.stripe_refund_jobs j
   LEFT JOIN shop.demo_commerce_ledger l ON l.order_id=j.order_id AND l.kind='refund'
    AND l.source=j.provider_id AND l.delta=-j.amount_minor AND j.status='succeeded'
   LEFT JOIN shop.demo_commerce_returns r ON r.id=j.return_id AND r.order_id=j.order_id
   WHERE j.order_id=o.id
  ) refunds
  CROSS JOIN LATERAL (
   SELECT greatest(0,coalesce((o.quote->>'subtotalMinor')::bigint,0)-coalesce((o.quote->>'discountMinor')::bigint,0)-
    coalesce((o.quote->>'creditMinor')::bigint,0)-greatest(0,refunds.confirmed-refunds.shipping)) AS base_minor
  ) net
 )
 SELECT jsonb_build_object('currency','GEL','orderCount',count(*)::text,
  'capturedMinor',coalesce(sum(capture),0)::text,'refundedMinor',coalesce(sum(confirmed),0)::text,
  'pendingRefundMinor',coalesce(sum(pending),0)::text,'refundCount',coalesce(sum(refund_count),0)::text,
  'netMinor',coalesce(sum(capture-confirmed),0)::text) ||
   CASE WHEN p_view='buyer' THEN '{}'::jsonb
    ELSE jsonb_build_object('sellerDueMinor',coalesce(sum(seller_due),0)::text,
     'unknownCommissionCount',(count(*) FILTER(WHERE seller_commission_bps IS NULL))::text) END
 INTO report FROM totals;
 RETURN report;
END
$$;
REVOKE ALL ON FUNCTION shop.stripe_order_finance(text,text) FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
GRANT EXECUTE ON FUNCTION shop.stripe_order_finance(text,text) TO eshop_public_app;
COMMIT;
