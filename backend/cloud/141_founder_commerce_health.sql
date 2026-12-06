BEGIN;

-- Operational confirmations are founder records, not public store policy.
CREATE TABLE shop.founder_store_launch_checks(
 store_id uuid NOT NULL REFERENCES shop.seller_stores(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('contact','returns')),
 confirmed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 actor_id uuid NOT NULL REFERENCES shop.local_users(id),
 PRIMARY KEY(store_id,kind)
);
ALTER TABLE shop.founder_store_launch_checks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.founder_store_launch_checks FROM PUBLIC,eshop_public_app,eshop_owner_runtime;

CREATE FUNCTION shop.founder_store_launch_confirm(p_actor uuid,p_store uuid,p_kind text,p_confirmed boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
BEGIN
 PERFORM 1 FROM shop.local_users WHERE id=p_actor AND role='admin' AND is_founder AND NOT blocked FOR SHARE;
 IF NOT FOUND THEN RETURN jsonb_build_object('error','founder_required'); END IF;
 IF p_store IS NULL OR p_kind IS NULL OR p_kind NOT IN ('contact','returns') OR p_confirmed IS NULL THEN
  RETURN jsonb_build_object('error','invalid'); END IF;
 PERFORM 1 FROM shop.seller_stores WHERE id=p_store AND status='approved' FOR SHARE;
 IF NOT FOUND THEN RETURN jsonb_build_object('error','store_not_found'); END IF;
 IF p_confirmed THEN
  INSERT INTO shop.founder_store_launch_checks(store_id,kind,actor_id) VALUES(p_store,p_kind,p_actor)
  ON CONFLICT(store_id,kind) DO UPDATE SET actor_id=excluded.actor_id,confirmed_at=excluded.confirmed_at;
 ELSE
  DELETE FROM shop.founder_store_launch_checks WHERE store_id=p_store AND kind=p_kind;
 END IF;
 INSERT INTO shop.admin_audit(actor_id,action,target)
 VALUES(p_actor,'store.launch.'||p_kind||CASE WHEN p_confirmed THEN '.confirmed' ELSE '.cleared' END,p_store::text);
 RETURN jsonb_build_object('ok',true);
END;
$$;

CREATE FUNCTION shop.founder_commerce_health(p_actor uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE launch jsonb; payments jsonb; simulated bigint;
BEGIN
 IF NOT shop.storefront_founder(p_actor) THEN RETURN jsonb_build_object('error','founder_required'); END IF;

 SELECT jsonb_build_object('stores',coalesce(jsonb_agg(to_jsonb(x) ORDER BY x."name",x."id"),'[]'::jsonb),
   'more',(SELECT count(*)>50 FROM shop.seller_stores WHERE status='approved'))
 INTO launch FROM (
 SELECT s.id,s.name,
  EXISTS(SELECT 1 FROM shop.founder_store_launch_checks a WHERE a.store_id=s.id AND a.kind='contact') AS "contactConfirmed",
  EXISTS(SELECT 1 FROM shop.founder_store_launch_checks a WHERE a.store_id=s.id AND a.kind='returns') AS "returnsConfirmed",
  EXISTS(SELECT 1 FROM shop.store_city_delivery_rates r WHERE r.store_id=s.id AND r.enabled AND r.fee_minor>=0 AND r.currency='GEL') AS "deliveryConfigured",
  (SELECT count(*)::int FROM shop.catalog_products p JOIN shop.product_details d ON d.product_id=p.id
     JOIN shop.product_inventory n ON n.product_id=p.id
   WHERE d.seller_id=s.id AND s.status='approved' AND p.status='active' AND p.currency='GEL' AND p.price>0 AND NOT d.is_demo
     AND p.payload->'demo' IS DISTINCT FROM 'true'::jsonb AND NOT(p.payload?'testBatch')
     AND p.payload->'catalogStarter' IS DISTINCT FROM 'true'::jsonb AND p.payload->'catalogRetired' IS DISTINCT FROM 'true'::jsonb
     AND btrim(p.title) !~* '^\[(სატესტო|test|demo)\]' AND shop.storefront_public_product(p.id)
     AND EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=s.owner_id AND NOT u.blocked)
     AND n.verified AND n.on_hand>n.reserved
     AND (NOT EXISTS(SELECT 1 FROM shop.variants v WHERE v.product_id=p.id) OR EXISTS(
       SELECT 1 FROM shop.variants v JOIN shop.variant_inventory i ON i.variant_id=v.id AND i.product_id=v.product_id
        WHERE v.product_id=p.id AND v.enabled AND i.verified AND i.on_hand>i.reserved))) AS "verifiedListings",
  shop.public_seller_accepts_orders(s.id) IS TRUE AS "acceptingOrders"
 FROM shop.seller_stores s WHERE s.status='approved' ORDER BY s.name,s.id LIMIT 50
 ) x;

 IF to_regclass('shop.storefront_rehearsal_orders') IS NOT NULL THEN
  SELECT count(*) INTO simulated FROM shop.storefront_rehearsal_orders;
 END IF;

 IF to_regclass('shop.stripe_order_attempts') IS NOT NULL AND to_regclass('shop.stripe_order_items') IS NOT NULL
    AND to_regclass('shop.stripe_order_delivery_windows') IS NOT NULL AND to_regclass('shop.stripe_pickup_agreements') IS NOT NULL
    AND to_regclass('shop.stripe_checkout_reconciliation') IS NOT NULL THEN
  -- Stripe-linked records only. Current platform's simulated orders never join these rows.
  WITH capture AS (
   SELECT l.order_id,sum(l.delta) AS amount,min(l.created_at) AS paid_at
   FROM shop.demo_commerce_ledger l WHERE l.kind='capture' AND l.source='stripe_checkout' GROUP BY l.order_id
  ), lines AS (
   SELECT a.provider_mode,a.checkout_id,a.amount_minor,a.status AS attempt_status,a.expires_at,o.id AS order_id,o.payment_status,
    o.fulfillment_status,c.amount,c.paid_at,
    CASE WHEN (o.quote->>'totalMinor')~'^[1-9][0-9]{0,7}$' THEN (o.quote->>'totalMinor')::integer END AS expected,
    w.max_days,p.deadline_at,p.confirmed_at
   FROM shop.stripe_order_attempts a LEFT JOIN shop.stripe_order_items i USING(checkout_id)
   LEFT JOIN shop.demo_commerce_orders o ON o.id=i.order_id LEFT JOIN capture c ON c.order_id=o.id
   LEFT JOIN shop.stripe_order_delivery_windows w ON w.order_id=o.id LEFT JOIN shop.stripe_pickup_agreements p ON p.order_id=o.id
  ), paid AS (
   SELECT provider_mode,checkout_id,count(order_id) AS orders,max(amount_minor) AS expected,sum(amount) AS captured,
    bool_and(amount IS NOT NULL AND expected IS NOT NULL AND amount=expected) AS lines_match
   FROM lines WHERE attempt_status='paid' GROUP BY provider_mode,checkout_id
  ), modes(mode) AS (VALUES ('sandbox'::text),('live'::text))
  SELECT jsonb_object_agg(m.mode,jsonb_build_object(
   'paidWithoutOrder',(SELECT count(*) FROM paid p WHERE p.provider_mode=m.mode AND p.orders=0),
   'paidOrderWithoutCapture',(SELECT count(*) FROM lines l WHERE l.provider_mode=m.mode AND l.payment_status IN ('paid','partially_refunded','refunded')
      AND (l.attempt_status<>'paid' OR l.amount IS NULL)),
   'captureMismatch',(SELECT count(*) FROM paid p WHERE p.provider_mode=m.mode AND p.orders>0
     AND (p.captured IS DISTINCT FROM p.expected::numeric OR NOT p.lines_match)),
   'stuckPayment',(SELECT count(DISTINCT l.checkout_id) FROM lines l WHERE l.provider_mode=m.mode AND l.attempt_status='reserved'
      AND l.expires_at<statement_timestamp()-interval '10 minutes'),
   'lateDelivery',(SELECT count(*) FROM lines l WHERE l.provider_mode=m.mode AND l.attempt_status='paid'
      AND l.payment_status IN ('paid','partially_refunded') AND l.fulfillment_status IN ('unfulfilled','preparing','shipped')
      AND ((l.deadline_at<statement_timestamp() AND l.confirmed_at IS NULL)
        OR (l.paid_at IS NOT NULL AND l.max_days IS NOT NULL AND l.paid_at+make_interval(days=>l.max_days)<statement_timestamp()))),
   'providerExceptions',(SELECT count(DISTINCT e.checkout_id) FROM shop.stripe_checkout_reconciliation e
      JOIN shop.stripe_order_attempts a USING(checkout_id) WHERE a.provider_mode=m.mode AND e.created_at>statement_timestamp()-interval '24 hours')
  )) INTO payments FROM modes m;
 END IF;
 RETURN jsonb_build_object('launch',launch,'reconciliation',payments,'simulationOrderCount',simulated);
END;
$$;
REVOKE EXECUTE ON FUNCTION shop.founder_store_launch_confirm(uuid,uuid,text,boolean),
 shop.founder_commerce_health(uuid) FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
GRANT EXECUTE ON FUNCTION shop.founder_store_launch_confirm(uuid,uuid,text,boolean),
 shop.founder_commerce_health(uuid) TO eshop_owner_runtime;
COMMIT;
