BEGIN;
CREATE TABLE shop.stripe_store_coupons(
 store_id uuid NOT NULL REFERENCES shop.seller_stores(id), code text NOT NULL CHECK(code~'^[A-Z0-9][A-Z0-9_-]{2,31}$'),
 percent integer NOT NULL CHECK(percent BETWEEN 1 AND 90), min_minor integer NOT NULL CHECK(min_minor BETWEEN 0 AND 10000000),
 enabled boolean NOT NULL DEFAULT true, ends_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(store_id,code)
);
CREATE TABLE shop.stripe_store_credit_grants(
 id uuid PRIMARY KEY, store_id uuid NOT NULL REFERENCES shop.seller_stores(id), buyer_id uuid NOT NULL REFERENCES shop.local_users(id),
 seller_id uuid NOT NULL REFERENCES shop.local_users(id), amount_minor integer NOT NULL CHECK(amount_minor BETWEEN 1 AND 1000000),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX stripe_store_credit_scope ON shop.stripe_store_credit_grants(store_id,buyer_id);
ALTER TABLE shop.stripe_store_coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.stripe_store_credit_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.stripe_store_coupons,shop.stripe_store_credit_grants FROM PUBLIC,eshop_public_app,eshop_owner_runtime,eshop_app;

-- Money that actually moved, excluding any refunded delivery amount. Only
-- Stripe's verified event can make a job succeeded. Dispute jobs refund the remainder.
CREATE FUNCTION shop.stripe_rewards_goods_refunded(p_order uuid,p_goods bigint) RETURNS bigint
 LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT CASE WHEN count(*) FILTER(WHERE j.kind='dispute')>0 THEN p_goods
  ELSE least(p_goods,coalesce(sum(j.amount_minor-coalesce(r.shipping_refund_minor,0)),0)) END
 FROM shop.stripe_refund_jobs j LEFT JOIN shop.demo_commerce_returns r ON r.id=j.return_id
 WHERE j.order_id=p_order AND j.status='succeeded'
$$;

CREATE FUNCTION shop.stripe_rewards_credit(p_store uuid,p_buyer uuid,p_except uuid DEFAULT NULL) RETURNS bigint
 LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT greatest(0,coalesce((SELECT sum(g.amount_minor) FROM shop.stripe_store_credit_grants g WHERE g.store_id=p_store AND g.buyer_id=p_buyer),0)-
 coalesce((SELECT sum(CASE
   WHEN a.status='reserved' THEN n.credit
   WHEN o.payment_status='refunded' THEN 0
   ELSE n.credit-n.credit*shop.stripe_rewards_goods_refunded(o.id,n.goods)/greatest(1,n.goods)
  END) FROM shop.stripe_order_items i
  JOIN shop.stripe_order_attempts a ON a.checkout_id=i.checkout_id
  JOIN shop.demo_commerce_orders o ON o.id=i.order_id
  CROSS JOIN LATERAL (SELECT (o.quote->>'creditMinor')::bigint credit,
    (o.quote->>'totalMinor')::bigint-(o.quote->>'shippingMinor')::bigint goods) n
  WHERE a.provider_mode='sandbox' AND a.status IN ('reserved','paid') AND o.buyer_id=p_buyer
     AND o.store_id=p_store AND o.id IS DISTINCT FROM p_except AND n.credit>0),0))
$$;

-- Award one point per full GEL of successfully paid retained merchandise;
-- one point represents one tetri (1%) and is not withdrawable. Read only:
-- there is no duplicated award to reconcile after webhooks or retries.
CREATE FUNCTION shop.stripe_rewards_points(p_buyer uuid,p_store uuid,p_order uuid DEFAULT NULL) RETURNS bigint
 LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce(sum(greatest(0,n.goods-shop.stripe_rewards_goods_refunded(o.id,n.goods))/100),0)::bigint
 FROM shop.stripe_order_items i
 JOIN shop.stripe_order_attempts a ON a.checkout_id=i.checkout_id
 JOIN shop.demo_commerce_orders o ON o.id=i.order_id
 JOIN shop.seller_stores s ON s.id=o.store_id AND s.owner_id<>o.buyer_id
 CROSS JOIN LATERAL (SELECT (o.quote->>'totalMinor')::bigint-(o.quote->>'shippingMinor')::bigint goods) n
 WHERE a.status='paid' AND a.provider_mode='sandbox' AND o.fulfillment_status='delivered'
  AND o.payment_status IN ('paid','partially_refunded')
  AND EXISTS(SELECT 1 FROM shop.demo_commerce_events e WHERE e.order_id=o.id AND e.kind='receipt_confirmed')
  AND o.buyer_id=p_buyer AND o.store_id=p_store AND (p_order IS NULL OR o.id=p_order)
$$;

CREATE FUNCTION shop.stripe_order_rewards_points(p_order uuid,p_role text) RETURNS bigint
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT shop.stripe_rewards_points(o.buyer_id,o.store_id,o.id)
 FROM shop.demo_commerce_orders o
 WHERE o.id=p_order
  AND shop.stripe_order_aftercare(p_order,p_role)->>'mode'='sandbox'
$$;

CREATE FUNCTION shop.stripe_rewards_quote(p_store uuid,p_coupon text,p_credit boolean,p_goods bigint,p_shipping bigint) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=shop.storefront_actor(); rebate bigint:=0; used bigint:=0; promo shop.stripe_store_coupons%ROWTYPE;
BEGIN
 IF a IS NULL OR p_goods NOT BETWEEN 1 AND 10000000 OR p_shipping NOT BETWEEN 0 AND 10000000
  OR p_goods IS NULL OR p_shipping IS NULL OR p_credit IS NULL OR (p_credit AND nullif(p_coupon,'') IS NOT NULL)
 THEN RETURN jsonb_build_object('error','invalid'); END IF;
 IF NOT EXISTS(SELECT 1 FROM shop.seller_stores s WHERE s.id=p_store AND s.status='approved') THEN
  RETURN jsonb_build_object('error','unavailable');
 END IF;
 IF nullif(p_coupon,'') IS NOT NULL THEN
  SELECT * INTO promo FROM shop.stripe_store_coupons c WHERE c.store_id=p_store AND c.code=p_coupon
   AND c.enabled AND c.ends_at>statement_timestamp() AND p_goods>=c.min_minor;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','coupon_unavailable'); END IF;
  rebate:=p_goods*promo.percent/100;
  IF rebate<=0 OR p_goods+p_shipping-rebate<200 THEN RETURN jsonb_build_object('error','coupon_unavailable'); END IF;
 ELSIF p_credit THEN
  used:=least(shop.stripe_rewards_credit(p_store,a),greatest(0,least(p_goods-1,p_goods+p_shipping-200)));
  IF used<=0 THEN RETURN jsonb_build_object('error','credit_unavailable'); END IF;
 END IF;
 RETURN jsonb_build_object('discountMinor',rebate,'creditMinor',used);
END $$;

CREATE FUNCTION shop.stripe_rewards_check_reservation() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE o shop.demo_commerce_orders%ROWTYPE; a shop.stripe_order_attempts%ROWTYPE; rebate int; used int; goods bigint; ship bigint; promo_code text;
 promo shop.stripe_store_coupons%ROWTYPE;
BEGIN
 SELECT * INTO STRICT o FROM shop.demo_commerce_orders WHERE id=NEW.order_id;
 rebate:=(o.quote->>'discountMinor')::int; used:=(o.quote->>'creditMinor')::int;
 promo_code:=nullif(o.quote->>'coupon','');
 IF rebate=0 AND used=0 AND promo_code IS NULL THEN RETURN NEW; END IF;
 SELECT * INTO STRICT a FROM shop.stripe_order_attempts WHERE checkout_id=NEW.checkout_id;
 goods:=(o.quote->>'subtotalMinor')::bigint; ship:=(o.quote->>'shippingMinor')::bigint;
 IF a.provider_mode<>'sandbox' OR shop.storefront_actor() IS DISTINCT FROM o.buyer_id
  OR (rebate>0 AND used>0) OR (o.quote->>'totalMinor')::bigint<200
 THEN RAISE EXCEPTION 'Invalid Stripe rewards reservation' USING ERRCODE='PT431'; END IF;
 IF promo_code IS NOT NULL THEN
  SELECT * INTO promo FROM shop.stripe_store_coupons c WHERE c.store_id=o.store_id AND c.code=promo_code AND c.enabled
   AND c.ends_at>clock_timestamp() AND goods>=c.min_minor FOR SHARE;
  IF NOT FOUND OR rebate<=0 OR used<>0 OR rebate<>goods*promo.percent/100 THEN
   RAISE EXCEPTION 'Coupon changed' USING ERRCODE='PT431';
  END IF;
 ELSIF used>0 THEN
  PERFORM pg_advisory_xact_lock(hashtextextended('easyshop:stripe-credit:'||o.store_id::text||':'||o.buyer_id::text,0));
  IF used<>least(shop.stripe_rewards_credit(o.store_id,o.buyer_id,o.id),greatest(0,least(goods-1,goods+ship-200))) THEN
   RAISE EXCEPTION 'Credit changed' USING ERRCODE='PT431';
  END IF;
 ELSE
  RAISE EXCEPTION 'Coupon required' USING ERRCODE='PT431';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER stripe_rewards_check_reservation AFTER INSERT ON shop.stripe_order_items
 FOR EACH ROW EXECUTE FUNCTION shop.stripe_rewards_check_reservation();

CREATE FUNCTION shop.stripe_rewards_dashboard(p_action text,p jsonb) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=shop.storefront_actor(); s uuid; b uuid; req uuid; result jsonb; stores jsonb; n int; old shop.stripe_store_credit_grants%ROWTYPE;
BEGIN
 IF a IS NULL OR NOT EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=a AND NOT u.blocked) THEN
  RETURN jsonb_build_object('error','forbidden');
 END IF;
 IF p_action='summary' THEN
  SELECT coalesce(jsonb_agg(jsonb_build_object('storeId',q.id,'storeName',q.name,'points',q.points,'creditMinor',q.credit) ORDER BY q.name,q.id),'[]'::jsonb) INTO result
  FROM (SELECT st.id,st.name,shop.stripe_rewards_points(a,st.id) points,shop.stripe_rewards_credit(st.id,a) credit
   FROM shop.seller_stores st WHERE EXISTS(SELECT 1 FROM shop.stripe_store_credit_grants g WHERE g.store_id=st.id AND g.buyer_id=a)
    OR EXISTS(SELECT 1 FROM shop.demo_commerce_orders o JOIN shop.stripe_order_items i ON i.order_id=o.id
    JOIN shop.stripe_order_attempts x ON x.checkout_id=i.checkout_id WHERE o.buyer_id=a AND o.store_id=st.id AND x.provider_mode='sandbox')
   ORDER BY st.name,st.id LIMIT 100) q;
  RETURN jsonb_build_object('mode','sandbox','currency','GEL','balances',result);
 END IF;
 BEGIN s:=(p->>'storeId')::uuid; EXCEPTION WHEN data_exception THEN RETURN jsonb_build_object('error','invalid'); END;
 IF p_action='manage' THEN
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name) ORDER BY name,id),'[]'::jsonb),(array_agg(id ORDER BY name,id))[1]
   INTO stores,b FROM shop.seller_stores WHERE owner_id=a AND status='approved';
  s:=coalesce(s,b);
  IF s IS NULL THEN RETURN jsonb_build_object('error','forbidden'); END IF;
 END IF;
 IF NOT EXISTS(SELECT 1 FROM shop.seller_stores WHERE id=s AND owner_id=a AND status='approved') THEN
  RETURN jsonb_build_object('error','forbidden');
 END IF;
 IF p_action='manage' THEN
  RETURN jsonb_build_object('mode','sandbox','currency','GEL','storeId',s,'stores',stores,'coupons',
   (SELECT coalesce(jsonb_agg(jsonb_build_object('code',q.code,'percent',q.percent,'minMinor',q.min_minor,'endsAt',q.ends_at,'enabled',q.enabled) ORDER BY q.code),'[]'::jsonb)
    FROM (SELECT * FROM shop.stripe_store_coupons WHERE store_id=s ORDER BY created_at DESC LIMIT 100) q),'buyers',
   (SELECT coalesce(jsonb_agg(jsonb_build_object('id',q.id,'name',q.display_name) ORDER BY q.display_name,q.id),'[]'::jsonb)
    FROM (SELECT u.id,u.display_name FROM shop.local_users u WHERE u.id<>a AND NOT u.blocked AND EXISTS(
     SELECT 1 FROM shop.demo_commerce_orders o JOIN shop.stripe_order_items i ON i.order_id=o.id
     JOIN shop.stripe_order_attempts x ON x.checkout_id=i.checkout_id WHERE o.buyer_id=u.id AND o.store_id=s
      AND x.provider_mode='sandbox' AND x.status='paid') ORDER BY u.display_name,u.id LIMIT 100) q));
 ELSIF p_action='coupon_create' THEN
  IF coalesce(p->>'code','')!~'^[A-Z0-9][A-Z0-9_-]{2,31}$' OR coalesce(p->>'percent','')!~'^[1-9][0-9]?$'
   OR (p->>'percent')::int>90 OR coalesce(p->>'minMinor','')!~'^(0|[1-9][0-9]{0,7})$' OR (p->>'minMinor')::bigint>10000000
   OR (p->>'endsAt')::timestamptz IS NULL OR (p->>'endsAt')::timestamptz<=statement_timestamp()
   OR (p->>'endsAt')::timestamptz>statement_timestamp()+interval '1 year' THEN RETURN jsonb_build_object('error','invalid'); END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('easyshop:stripe-coupon:'||s::text,0));
  IF (SELECT count(*) FROM shop.stripe_store_coupons WHERE store_id=s)>=100 THEN RETURN jsonb_build_object('error','conflict'); END IF;
  INSERT INTO shop.stripe_store_coupons(store_id,code,percent,min_minor,ends_at)
   VALUES(s,p->>'code',(p->>'percent')::int,(p->>'minMinor')::int,(p->>'endsAt')::timestamptz) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','conflict'); END IF;
 ELSIF p_action='coupon_set_enabled' THEN
  IF jsonb_typeof(p->'enabled') IS DISTINCT FROM 'boolean' THEN RETURN jsonb_build_object('error','invalid'); END IF;
  UPDATE shop.stripe_store_coupons SET enabled=(p->>'enabled')::boolean WHERE store_id=s AND code=p->>'code' AND ends_at>statement_timestamp();
  IF NOT FOUND THEN RETURN jsonb_build_object('error','unavailable'); END IF;
 ELSIF p_action='credit_grant' THEN
  b:=(p->>'buyerId')::uuid; req:=(p->>'id')::uuid; n:=(p->>'amountMinor')::int;
  IF b IS NULL OR req IS NULL OR n NOT BETWEEN 1 AND 1000000 OR n IS NULL OR b=a THEN RETURN jsonb_build_object('error','invalid'); END IF;
  IF NOT EXISTS(SELECT 1 FROM shop.demo_commerce_orders o JOIN shop.stripe_order_items i ON i.order_id=o.id
    JOIN shop.stripe_order_attempts x ON x.checkout_id=i.checkout_id JOIN shop.local_users u ON u.id=o.buyer_id AND NOT u.blocked
    WHERE o.buyer_id=b AND o.store_id=s AND x.provider_mode='sandbox' AND x.status='paid') THEN
   RETURN jsonb_build_object('error','unavailable');
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('easyshop:stripe-credit:'||s::text||':'||b::text,0));
  INSERT INTO shop.stripe_store_credit_grants VALUES(req,s,b,a,n,clock_timestamp()) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN
   SELECT * INTO old FROM shop.stripe_store_credit_grants WHERE id=req;
   IF old.store_id IS DISTINCT FROM s OR old.buyer_id IS DISTINCT FROM b OR old.seller_id IS DISTINCT FROM a OR old.amount_minor IS DISTINCT FROM n THEN
    RETURN jsonb_build_object('error','conflict');
   END IF;
  END IF;
 ELSE RETURN jsonb_build_object('error','invalid');
 END IF;
 RETURN jsonb_build_object('mode','sandbox','ok',true);
EXCEPTION WHEN data_exception THEN RETURN jsonb_build_object('error','invalid');
END $$;

REVOKE EXECUTE ON FUNCTION shop.stripe_rewards_goods_refunded(uuid,bigint),shop.stripe_rewards_credit(uuid,uuid,uuid),
 shop.stripe_rewards_points(uuid,uuid,uuid),shop.stripe_order_rewards_points(uuid,text),
 shop.stripe_rewards_quote(uuid,text,boolean,bigint,bigint),shop.stripe_rewards_check_reservation(),shop.stripe_rewards_dashboard(text,jsonb)
 FROM PUBLIC,eshop_public_app,eshop_owner_runtime,eshop_app;
GRANT EXECUTE ON FUNCTION shop.stripe_rewards_quote(uuid,text,boolean,bigint,bigint),shop.stripe_rewards_dashboard(text,jsonb),shop.stripe_order_rewards_points(uuid,text) TO eshop_public_app;
COMMIT;
