BEGIN;

-- Local/deprecated orders are not migrated to Stripe. Restrict changes to
-- genuine Stripe-linked orders without exposing provider or destination data.
CREATE FUNCTION shop.stripe_order_delivery_guard() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE checkout_status text;
BEGIN
 IF NEW.fulfillment_status IS NOT DISTINCT FROM OLD.fulfillment_status OR
    NEW.fulfillment_status NOT IN ('preparing','shipped','delivered')
 THEN RETURN NEW; END IF;
 SELECT a.status INTO checkout_status
  FROM shop.stripe_order_items i JOIN shop.stripe_order_attempts a USING (checkout_id)
  WHERE i.order_id=OLD.id;
 IF NOT FOUND THEN RETURN NEW; END IF;
 IF checkout_status IS DISTINCT FROM 'paid'
  OR NOT EXISTS(SELECT 1 FROM shop.demo_commerce_ledger l
       WHERE l.order_id=OLD.id AND l.kind='capture' AND l.source='stripe_checkout')
 THEN RAISE EXCEPTION 'Stripe fulfillment requires a reconciled Stripe capture' USING ERRCODE='PT428'; END IF;
 IF NEW.fulfillment_status='shipped' AND OLD.quote->>'delivery'='pickup' AND NEW.tracking IS NOT NULL
 THEN RAISE EXCEPTION 'Pickup does not use a tracking code' USING ERRCODE='PT429'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER stripe_order_delivery_guard BEFORE UPDATE OF fulfillment_status ON shop.demo_commerce_orders
 FOR EACH ROW EXECUTE FUNCTION shop.stripe_order_delivery_guard();
REVOKE EXECUTE ON FUNCTION shop.stripe_order_delivery_guard() FROM PUBLIC,eshop_public_app,eshop_owner_runtime;

-- Snapshot configured dates with the frozen paid order, not whatever
-- delivery rate is present when the order is opened at a later date.
CREATE TABLE shop.stripe_order_delivery_windows(
 order_id uuid PRIMARY KEY REFERENCES shop.stripe_order_items(order_id) ON DELETE CASCADE,
 min_days integer NOT NULL CHECK(min_days BETWEEN 0 AND 365),
 max_days integer NOT NULL CHECK(max_days BETWEEN min_days AND 365)
);
ALTER TABLE shop.stripe_order_delivery_windows ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.stripe_order_delivery_windows FROM PUBLIC,eshop_public_app,eshop_owner_runtime;

CREATE FUNCTION shop.stripe_save_order_delivery(p_checkout uuid,p_windows jsonb) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_actor(); o record; bounds jsonb; live_rate record; stored record;
BEGIN
 IF a IS NULL OR NOT EXISTS(SELECT 1 FROM shop.stripe_order_attempts t JOIN shop.local_users u ON u.id=t.buyer_id AND NOT u.blocked
  WHERE t.checkout_id=p_checkout AND t.buyer_id=a AND t.status='reserved')
  OR jsonb_typeof(p_windows) IS DISTINCT FROM 'object' OR pg_column_size(p_windows)>8192
 THEN RAISE EXCEPTION 'Delivery quote no longer valid' USING ERRCODE='PT430'; END IF;
 FOR o IN SELECT d.id,d.store_id,d.quote FROM shop.stripe_order_items i JOIN shop.demo_commerce_orders d ON d.id=i.order_id
  WHERE i.checkout_id=p_checkout AND d.buyer_id=a AND d.quote->>'delivery'='courier'
 LOOP
  bounds:=p_windows->o.store_id::text;
  SELECT r.fee_minor,r.min_days,r.max_days INTO live_rate FROM shop.store_city_delivery_rates r
   WHERE r.store_id=o.store_id AND r.country='GE' AND r.city_key=lower(o.quote->>'city')
    AND r.method='courier' AND r.currency=o.quote->>'currency' AND r.enabled
   FOR SHARE;
  IF NOT FOUND OR live_rate.fee_minor::text IS DISTINCT FROM o.quote->>'shippingMinor'
   OR jsonb_typeof(bounds) IS DISTINCT FROM 'object'
   OR live_rate.min_days::text IS DISTINCT FROM bounds->>'minDays'
   OR live_rate.max_days::text IS DISTINCT FROM bounds->>'maxDays'
  THEN RAISE EXCEPTION 'Delivery quote no longer valid' USING ERRCODE='PT430'; END IF;
  INSERT INTO shop.stripe_order_delivery_windows(order_id,min_days,max_days)
   VALUES(o.id,live_rate.min_days,live_rate.max_days) ON CONFLICT(order_id) DO NOTHING;
  SELECT w.min_days,w.max_days INTO stored FROM shop.stripe_order_delivery_windows w WHERE w.order_id=o.id;
  IF (stored.min_days,stored.max_days) IS DISTINCT FROM (live_rate.min_days,live_rate.max_days)
  THEN RAISE EXCEPTION 'Delivery quote no longer valid' USING ERRCODE='PT430'; END IF;
 END LOOP;
END $$;

CREATE FUNCTION shop.stripe_get_order_delivery_window(p_order uuid,p_role text) RETURNS jsonb
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT jsonb_build_object('minDays',w.min_days,'maxDays',w.max_days)
 FROM shop.stripe_order_delivery_windows w JOIN shop.demo_commerce_orders o ON o.id=w.order_id
 JOIN shop.local_users u ON u.id=shop.storefront_actor() AND NOT u.blocked
 WHERE w.order_id=p_order AND (
  (p_role='buyer' AND o.buyer_id=u.id) OR
  (p_role='seller' AND o.payment_status IN ('paid','partially_refunded','refunded') AND
   EXISTS(SELECT 1 FROM shop.seller_stores s WHERE s.id=o.store_id AND s.owner_id=u.id AND s.status='approved')) OR
  (p_role='admin' AND shop.storefront_founder(u.id)))
$$;
REVOKE EXECUTE ON FUNCTION shop.stripe_save_order_delivery(uuid,jsonb),
 shop.stripe_get_order_delivery_window(uuid,text) FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
GRANT EXECUTE ON FUNCTION shop.stripe_save_order_delivery(uuid,jsonb),
 shop.stripe_get_order_delivery_window(uuid,text) TO eshop_public_app;
COMMIT;
