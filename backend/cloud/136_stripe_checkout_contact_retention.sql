BEGIN;

-- Requires 126–128, staged together with the Stripe release. No policy value,
-- cron job, or delivery row is written here. Protect delivery evidence while
-- a provider dispute or refund is active, and for the approved interval after
-- its latest update. Existing app dispute and return guards continue to apply.
CREATE OR REPLACE FUNCTION shop.purge_delivered_checkout_contacts() RETURNS integer
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
 policy_days integer;
 cutoff timestamptz;
 candidate uuid;
 checkout uuid;
 removed integer:=0;
 n integer;
BEGIN
 -- Hold policy stable for this bounded run. Null means no deletion.
 SELECT retention_days INTO policy_days FROM shop.local_checkout_contact_retention WHERE singleton FOR SHARE;
 IF policy_days IS NULL THEN RETURN 0; END IF;
 cutoff:=pg_catalog.clock_timestamp()-pg_catalog.make_interval(days=>policy_days);

 -- Order writers serialize on the same row. Do not retain buyer identity or
 -- contact data in logs; return only a count to the scheduler/operator.
 FOR candidate IN
  SELECT o.id FROM shop.demo_commerce_orders o
   WHERE o.quote->>'inventoryMode'='physical-v1' AND o.quote->>'delivery'='courier'
    AND o.fulfillment_status='delivered' AND o.payment_status IN ('paid','partially_refunded','refunded')
    AND o.updated_at<cutoff
    AND EXISTS(SELECT 1 FROM shop.local_checkout_delivery d WHERE d.order_id=o.id)
    AND EXISTS(SELECT 1 FROM shop.demo_commerce_events e WHERE e.order_id=o.id AND e.kind IN ('fulfillment_delivered','receipt_confirmed') AND e.at<cutoff)
    AND NOT EXISTS(SELECT 1 FROM shop.demo_commerce_events e WHERE e.order_id=o.id AND e.kind IN ('fulfillment_delivered','receipt_confirmed') AND e.at>=cutoff)
    AND NOT EXISTS(SELECT 1 FROM shop.demo_commerce_disputes d WHERE d.order_id=o.id AND d.status='open')
    AND NOT EXISTS(SELECT 1 FROM shop.demo_commerce_returns r WHERE r.order_id=o.id AND r.status='pending')
    AND NOT EXISTS(SELECT 1 FROM shop.stripe_order_items m JOIN shop.stripe_card_disputes d USING(checkout_id)
     WHERE m.order_id=o.id AND (d.status NOT IN ('warning_closed','won','lost','prevented') OR d.updated_at>=cutoff))
    AND NOT EXISTS(SELECT 1 FROM shop.stripe_refund_jobs j WHERE j.order_id=o.id
     AND (j.status IN ('queued','pending','requires_action') OR j.updated_at>=cutoff))
  ORDER BY o.updated_at,o.id LIMIT 100 FOR UPDATE OF o SKIP LOCKED
 LOOP
  -- Stripe writers lock the attempt first, then may lock the order.
  -- Never wait on the attempt while holding the order lock.
  BEGIN
   SELECT a.checkout_id INTO checkout FROM shop.stripe_order_items m
    JOIN shop.stripe_order_attempts a USING(checkout_id)
    WHERE m.order_id=candidate FOR UPDATE OF a NOWAIT;
  EXCEPTION WHEN lock_not_available THEN
   CONTINUE;
  END;
  -- Take a fresh snapshot after locking to catch a return or dispute committed
  -- while the first query was selecting a candidate.
  DELETE FROM shop.local_checkout_delivery d WHERE d.order_id=candidate
   AND NOT EXISTS(SELECT 1 FROM shop.demo_commerce_disputes x WHERE x.order_id=candidate AND x.status='open')
   AND NOT EXISTS(SELECT 1 FROM shop.demo_commerce_returns r WHERE r.order_id=candidate AND r.status='pending')
   AND NOT EXISTS(SELECT 1 FROM shop.demo_commerce_events e WHERE e.order_id=candidate AND e.kind IN ('fulfillment_delivered','receipt_confirmed') AND e.at>=cutoff)
   AND NOT EXISTS(SELECT 1 FROM shop.stripe_card_disputes d WHERE d.checkout_id=checkout
    AND (d.status NOT IN ('warning_closed','won','lost','prevented') OR d.updated_at>=cutoff))
   AND NOT EXISTS(SELECT 1 FROM shop.stripe_refund_jobs j WHERE j.order_id=candidate
    AND (j.status IN ('queued','pending','requires_action') OR j.updated_at>=cutoff));
  GET DIAGNOSTICS n=ROW_COUNT;
  removed:=removed+n;
 END LOOP;
 RETURN removed;
END $$;
REVOKE EXECUTE ON FUNCTION shop.purge_delivered_checkout_contacts() FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
COMMIT;
