BEGIN;
CREATE TABLE shop.business_reward_coupons(
 code text PRIMARY KEY CHECK(code ~ '^[A-Z0-9][A-Z0-9_-]{2,31}$'),
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 100),
 percent integer NOT NULL CHECK(percent BETWEEN 1 AND 75),
 min_minor integer NOT NULL DEFAULT 0 CHECK(min_minor BETWEEN 0 AND 100000000),
 enabled boolean NOT NULL DEFAULT true,
 starts_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 ends_at timestamptz NOT NULL,
 created_by uuid NOT NULL REFERENCES shop.local_users(id),
 CHECK(ends_at>starts_at)
);
CREATE TABLE shop.business_reward_credits(
 id uuid PRIMARY KEY,
 beneficiary uuid NOT NULL REFERENCES shop.local_users(id),
 issuer uuid NOT NULL REFERENCES shop.local_users(id),
 amount_minor integer NOT NULL CHECK(amount_minor BETWEEN 1 AND 1000000),
 note text NOT NULL CHECK(length(btrim(note)) BETWEEN 1 AND 120),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 revoked_at timestamptz,
 revoked_by uuid REFERENCES shop.local_users(id),
 CHECK((revoked_at IS NULL)=(revoked_by IS NULL))
);
CREATE INDEX business_reward_credit_beneficiary ON shop.business_reward_credits(beneficiary,created_at DESC,id);
ALTER TABLE shop.business_reward_coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.business_reward_credits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.business_reward_coupons,shop.business_reward_credits FROM PUBLIC,eshop_public_app,eshop_owner_runtime,eshop_app;

-- This feature has no authority over the payable quote, stock holds, refunds,
-- wallet balances, or payment status. Preview is bounded and informational.
CREATE FUNCTION shop.business_rewards(action text,p jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_actor(); founder boolean; now_at timestamptz:=statement_timestamp();
 code_value text:=p->>'code'; promo shop.business_reward_coupons%ROWTYPE;
 recipient uuid; credit shop.business_reward_credits%ROWTYPE; points bigint; subtotal bigint;
 projected bigint; coupons jsonb; credits jsonb; credit_total bigint; until_at timestamptz;
BEGIN
 SELECT u.is_founder AND u.role='admin' INTO founder FROM shop.local_users u WHERE u.id=a AND NOT u.blocked;
 IF NOT FOUND THEN RETURN jsonb_build_object('error','unauthorized'); END IF;
 IF action='summary' THEN
  -- One non-cash point per delivered order placed with a different seller.
  -- Each conversation is counted once; cancelled or returned orders do not count.
  SELECT count(*) INTO points FROM shop.purchase_chat_threads t
   LEFT JOIN shop.purchase_chat_commerce c ON c.thread_id=t.id
   WHERE t.buyer_id=a AND t.seller_id<>a AND t.milestone='delivered'
    AND coalesce(c.cancellation->>'status','') NOT IN ('approved','pending')
    AND coalesce(c.return_request->>'status','') NOT IN ('approved','pending')
    AND NOT EXISTS(SELECT 1 FROM shop.purchase_chat_line_returns r WHERE r.thread_id=t.id AND r.status IN ('approved','pending'));
  SELECT coalesce(sum(amount_minor) FILTER(WHERE revoked_at IS NULL),0) INTO credit_total
   FROM shop.business_reward_credits WHERE beneficiary=a;
  SELECT coalesce(jsonb_agg(row_to_json(c)),'[]'::jsonb) INTO credits FROM (
   SELECT id,amount_minor AS "amountMinor",note,created_at AS "createdAt",revoked_at AS "revokedAt"
   FROM shop.business_reward_credits WHERE beneficiary=a ORDER BY created_at DESC,id DESC LIMIT 50
  ) c;
  RETURN jsonb_build_object('points',points,'creditMinor',credit_total,'credits',credits,'currency','GEL','redeemable',false);
 END IF;
 IF action='coupon_preview' THEN
  SELECT * INTO promo FROM shop.business_reward_coupons c WHERE c.code=code_value AND c.enabled AND c.starts_at<=now_at AND c.ends_at>now_at;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','unavailable'); END IF;
  SELECT round(cp.price*100)::bigint*(p->>'quantity')::bigint INTO subtotal FROM shop.catalog_products cp
   WHERE cp.id=p->>'productId' AND cp.currency='GEL' AND cp.stock>=(p->>'quantity')::integer
    AND shop.storefront_public_product(cp.id);
  IF NOT FOUND THEN RETURN jsonb_build_object('error','unavailable'); END IF;
  IF subtotal<promo.min_minor THEN RETURN jsonb_build_object('eligible',false,'minimumMinor',promo.min_minor,'currency','GEL','applied',false); END IF;
  projected:=floor(subtotal::numeric*promo.percent/100)::bigint;
  RETURN jsonb_build_object('eligible',true,'code',promo.code,'name',promo.name,'percent',promo.percent,'subtotalMinor',subtotal,
   'discountMinor',projected,'projectedMinor',subtotal-projected,'currency','GEL','applied',false);
 END IF;
 IF founder IS DISTINCT FROM true THEN RETURN jsonb_build_object('error','forbidden'); END IF;
 IF action='admin' THEN
  SELECT coalesce(jsonb_agg(row_to_json(c)),'[]'::jsonb) INTO coupons FROM (
   SELECT code,name,percent,min_minor AS "minimumMinor",enabled,ends_at AS "endsAt",enabled AND starts_at<=now_at AND ends_at>now_at AS active
   FROM shop.business_reward_coupons ORDER BY starts_at DESC,code LIMIT 100
  ) c;
  SELECT coalesce(jsonb_agg(row_to_json(c)),'[]'::jsonb) INTO credits FROM (
   SELECT g.id,g.amount_minor AS "amountMinor",g.note,g.created_at AS "createdAt",g.revoked_at AS "revokedAt", u.email
   FROM shop.business_reward_credits g JOIN shop.local_users u ON u.id=g.beneficiary ORDER BY g.created_at DESC,g.id DESC LIMIT 50
  ) c;
  RETURN jsonb_build_object('coupons',coupons,'credits',credits,'currency','GEL','redeemable',false);
 END IF;
 IF action='coupon_create' THEN
  until_at:=(p->>'endsAt')::timestamptz;
  IF until_at<=now_at OR until_at>now_at+interval '365 days' THEN RETURN jsonb_build_object('error','invalid'); END IF;
  INSERT INTO shop.business_reward_coupons(code,name,percent,min_minor,ends_at,created_by)
   VALUES(code_value,p->>'name',(p->>'percent')::int,(p->>'minimumMinor')::int,until_at,a)
   ON CONFLICT(code) DO NOTHING;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','duplicate'); END IF;
 ELSIF action='coupon_set_enabled' THEN
  UPDATE shop.business_reward_coupons c SET enabled=(p->>'enabled')::boolean WHERE c.code=code_value AND c.ends_at>now_at;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','unavailable'); END IF;
 ELSIF action='credit_grant' THEN
  SELECT u.id INTO recipient FROM shop.local_users u WHERE u.email=p->>'email' AND NOT u.blocked;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','account_not_found'); END IF;
  INSERT INTO shop.business_reward_credits(id,beneficiary,issuer,amount_minor,note)
   VALUES((p->>'id')::uuid,recipient,a,(p->>'amountMinor')::int,p->>'note')
   ON CONFLICT(id) DO NOTHING;
  IF NOT FOUND THEN
   SELECT * INTO credit FROM shop.business_reward_credits WHERE id=(p->>'id')::uuid;
   IF credit.beneficiary IS DISTINCT FROM recipient OR credit.issuer IS DISTINCT FROM a
     OR credit.amount_minor IS DISTINCT FROM (p->>'amountMinor')::int OR credit.note IS DISTINCT FROM p->>'note'
   THEN RETURN jsonb_build_object('error','duplicate'); END IF;
  END IF;
 ELSIF action='credit_revoke' THEN
  UPDATE shop.business_reward_credits SET revoked_at=now_at,revoked_by=a WHERE id=(p->>'id')::uuid AND revoked_at IS NULL;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','unavailable'); END IF;
 ELSE RETURN jsonb_build_object('error','invalid');
 END IF;
 RETURN jsonb_build_object('ok',true);
END;
$$;
REVOKE ALL ON FUNCTION shop.business_rewards(text,jsonb) FROM PUBLIC,eshop_owner_runtime,eshop_app;
GRANT EXECUTE ON FUNCTION shop.business_rewards(text,jsonb) TO eshop_public_app;
COMMIT;
