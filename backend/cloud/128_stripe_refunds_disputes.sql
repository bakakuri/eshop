BEGIN;

CREATE TABLE shop.stripe_refund_jobs (
 id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
 order_id uuid NOT NULL REFERENCES shop.stripe_order_items(order_id),
 return_id uuid UNIQUE REFERENCES shop.demo_commerce_returns(id),
 kind text NOT NULL CHECK(kind IN ('return','dispute')),
 requested_by uuid NOT NULL REFERENCES shop.local_users(id),
 reason text NOT NULL CHECK(length(reason) BETWEEN 3 AND 500),
 amount_minor integer NOT NULL CHECK(amount_minor>0),
 provider_id text UNIQUE CHECK(provider_id~'^re_[A-Za-z0-9]{8,250}$'),
 status text NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','pending','requires_action','succeeded','failed','canceled')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK((kind='return')=(return_id IS NOT NULL)),
 CHECK(status='queued' OR provider_id IS NOT NULL)
);
CREATE UNIQUE INDEX stripe_dispute_refund_one ON shop.stripe_refund_jobs(order_id) WHERE kind='dispute';
CREATE UNIQUE INDEX stripe_order_one_refund_in_flight ON shop.stripe_refund_jobs(order_id) WHERE status IN ('queued','pending','requires_action');
CREATE TABLE shop.stripe_card_disputes (
 provider_id text PRIMARY KEY CHECK(provider_id~'^du_[A-Za-z0-9]{8,250}$'),
 checkout_id uuid NOT NULL REFERENCES shop.stripe_order_attempts(checkout_id),
 status text NOT NULL CHECK(status IN ('warning_needs_response','warning_under_review','warning_closed','needs_response','under_review','won','lost','prevented')),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX stripe_card_disputes_checkout_idx ON shop.stripe_card_disputes(checkout_id);
ALTER TABLE shop.stripe_refund_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.stripe_card_disputes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.stripe_refund_jobs,shop.stripe_card_disputes FROM PUBLIC,eshop_public_app,eshop_owner_runtime;

CREATE FUNCTION shop.stripe_refund_job_snapshot(j shop.stripe_refund_jobs) RETURNS jsonb
 LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('jobId',j.id,'orderId',j.order_id,'returnId',j.return_id,'kind',j.kind,
  'providerMode',t.provider_mode,'paymentIntentId',t.payment_intent_id,'amountMinor',j.amount_minor,
  'providerId',j.provider_id,'currency',t.currency,'status',j.status,
  'canRetryCreate',j.created_at>clock_timestamp()-interval '20 hours')
 FROM shop.stripe_order_items m JOIN shop.stripe_order_attempts t USING(checkout_id) WHERE m.order_id=j.order_id;
$$;

CREATE FUNCTION shop.stripe_prepare_refund(p_founder uuid,p_order uuid,p_return uuid,p_kind text,p_reason text) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE o shop.demo_commerce_orders%ROWTYPE; r shop.demo_commerce_returns%ROWTYPE;
 j shop.stripe_refund_jobs%ROWTYPE; checkout uuid; amount integer; reason_text text:=btrim(p_reason);
BEGIN
 IF NOT shop.storefront_founder(p_founder) THEN RETURN jsonb_build_object('error','forbidden'); END IF;
 IF length(coalesce(reason_text,'')) NOT BETWEEN 3 AND 500 OR p_kind IS NULL OR p_kind NOT IN ('return','dispute')
  OR (p_kind='return')<>(p_return IS NOT NULL) THEN RETURN jsonb_build_object('error','invalid'); END IF;
 SELECT m.checkout_id INTO checkout FROM shop.stripe_order_items m WHERE m.order_id=p_order;
 IF NOT FOUND THEN RETURN jsonb_build_object('error','not_found'); END IF;
 PERFORM 1 FROM shop.stripe_order_attempts WHERE checkout_id=checkout AND status='paid' AND provider_mode='sandbox' FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('error','conflict'); END IF;
 SELECT * INTO o FROM shop.demo_commerce_orders WHERE id=p_order FOR UPDATE;
 SELECT * INTO j FROM shop.stripe_refund_jobs WHERE order_id=p_order AND kind=p_kind AND return_id IS NOT DISTINCT FROM p_return;
 IF FOUND THEN
  IF j.status='queued' AND EXISTS(SELECT 1 FROM shop.stripe_card_disputes d WHERE d.checkout_id=checkout AND d.status NOT IN ('warning_closed','won','prevented'))
  THEN RETURN jsonb_build_object('error','conflict'); END IF;
  IF j.reason<>reason_text THEN RETURN jsonb_build_object('error','conflict'); END IF;
  RETURN shop.stripe_refund_job_snapshot(j);
 END IF;
 IF o.payment_status NOT IN ('paid','partially_refunded')
  OR EXISTS(SELECT 1 FROM shop.stripe_refund_jobs WHERE order_id=p_order AND status IN ('queued','pending','requires_action'))
  OR EXISTS(SELECT 1 FROM shop.stripe_card_disputes d WHERE d.checkout_id=checkout AND d.status NOT IN ('warning_closed','won','prevented'))
 THEN RETURN jsonb_build_object('error','conflict'); END IF;
 IF p_kind='return' THEN
  SELECT * INTO r FROM shop.demo_commerce_returns WHERE id=p_return AND order_id=p_order AND status='pending' AND line_items IS NOT NULL FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','not_found'); END IF;
  amount:=r.amount_minor;
 ELSE
  IF NOT EXISTS(SELECT 1 FROM shop.demo_commerce_disputes WHERE order_id=p_order AND status='open')
   OR EXISTS(SELECT 1 FROM shop.demo_commerce_returns WHERE order_id=p_order AND status='pending')
  THEN RETURN jsonb_build_object('error','conflict'); END IF;
  amount:=(o.quote->>'totalMinor')::integer-o.refunded_minor;
 END IF;
 IF amount NOT BETWEEN 1 AND (o.quote->>'totalMinor')::integer-o.refunded_minor THEN RETURN jsonb_build_object('error','conflict'); END IF;
 INSERT INTO shop.stripe_refund_jobs(order_id,return_id,kind,requested_by,reason,amount_minor)
 VALUES(p_order,p_return,p_kind,p_founder,reason_text,amount) RETURNING * INTO j;
 INSERT INTO shop.demo_commerce_events(order_id,kind,actor_role) VALUES(p_order,'stripe_refund_queued','admin');
 RETURN shop.stripe_refund_job_snapshot(j);
END $$;

CREATE FUNCTION shop.stripe_read_refund_job(p_job uuid) RETURNS jsonb
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT shop.stripe_refund_job_snapshot(j) FROM shop.stripe_refund_jobs j WHERE j.id=p_job;
$$;

CREATE OR REPLACE FUNCTION shop.stripe_protect_checkout() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE expected text; approved_total bigint;
BEGIN
 SELECT t.status INTO expected FROM shop.stripe_order_items m JOIN shop.stripe_order_attempts t USING(checkout_id) WHERE m.order_id=OLD.id;
 IF NOT FOUND THEN RETURN NEW; END IF;
 IF NEW.refunded_minor<>OLD.refunded_minor OR
  (NEW.payment_status<>OLD.payment_status AND NEW.payment_status IN ('partially_refunded','refunded')) THEN
  SELECT coalesce(sum(amount_minor),0) INTO approved_total FROM shop.stripe_refund_jobs WHERE order_id=OLD.id AND status='succeeded';
  IF approved_total=NEW.refunded_minor AND NEW.refunded_minor>OLD.refunded_minor AND OLD.payment_status IN ('paid','partially_refunded')
   AND NEW.payment_status=(CASE WHEN approved_total=(OLD.quote->>'totalMinor')::integer THEN 'refunded' ELSE 'partially_refunded' END) THEN
   RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Stripe refund not verified' USING ERRCODE='PT427';
 END IF;
 IF NEW.payment_status<>OLD.payment_status AND (NEW.payment_status NOT IN ('paid','expired') OR NEW.payment_status<>expected)
 THEN RAISE EXCEPTION 'Stripe status not verified' USING ERRCODE='PT427'; END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION shop.stripe_protect_return() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM shop.stripe_order_items WHERE order_id=OLD.order_id) AND (
  (NEW.status='approved' AND NOT EXISTS(SELECT 1 FROM shop.stripe_refund_jobs WHERE return_id=OLD.id AND status='succeeded'))
  OR (NEW.status='rejected' AND EXISTS(SELECT 1 FROM shop.stripe_refund_jobs WHERE return_id=OLD.id AND status IN ('queued','pending','requires_action','succeeded')))
 ) THEN RAISE EXCEPTION 'Stripe refund not verified' USING ERRCODE='PT427'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER stripe_protect_return BEFORE UPDATE OF status ON shop.demo_commerce_returns
 FOR EACH ROW WHEN(OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION shop.stripe_protect_return();

CREATE FUNCTION shop.stripe_protect_platform_dispute() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF OLD.status='open' AND NEW.status='resolved' AND EXISTS(SELECT 1 FROM shop.stripe_refund_jobs WHERE order_id=OLD.order_id
  AND kind='dispute' AND status IN ('queued','pending','requires_action'))
 THEN RAISE EXCEPTION 'Stripe dispute refund still in progress' USING ERRCODE='PT427'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER stripe_protect_platform_dispute BEFORE UPDATE OF status ON shop.demo_commerce_disputes
 FOR EACH ROW EXECUTE FUNCTION shop.stripe_protect_platform_dispute();

CREATE FUNCTION shop.stripe_block_legacy_settlement() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM shop.stripe_order_items WHERE order_id=NEW.order_id) THEN
  RAISE EXCEPTION 'Stripe seller payout not enabled' USING ERRCODE='PT427';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER stripe_block_legacy_settlement BEFORE INSERT ON shop.demo_seller_settlements
 FOR EACH ROW EXECUTE FUNCTION shop.stripe_block_legacy_settlement();

CREATE FUNCTION shop.stripe_apply_refund(p_job uuid,p_refund text,p_status text,p_intent text,p_minor integer,p_currency text) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE j shop.stripe_refund_jobs%ROWTYPE; o shop.demo_commerce_orders%ROWTYPE;
 checkout uuid; t shop.stripe_order_attempts%ROWTYPE; result_minor integer; next_state text;
BEGIN
 SELECT m.checkout_id INTO checkout FROM shop.stripe_refund_jobs f JOIN shop.stripe_order_items m ON m.order_id=f.order_id WHERE f.id=p_job;
 IF NOT FOUND THEN RETURN jsonb_build_object('error','not_found'); END IF;
 SELECT * INTO t FROM shop.stripe_order_attempts WHERE checkout_id=checkout FOR UPDATE;
 SELECT * INTO j FROM shop.stripe_refund_jobs WHERE id=p_job FOR UPDATE;
 IF t.payment_intent_id IS DISTINCT FROM p_intent OR t.currency IS DISTINCT FROM p_currency OR j.amount_minor IS DISTINCT FROM p_minor
  OR coalesce(p_refund,'')!~'^re_[A-Za-z0-9]{8,250}$' OR j.provider_id IS NOT NULL AND j.provider_id<>p_refund
  OR p_status IS NULL OR p_status NOT IN ('pending','requires_action','succeeded','failed','canceled')
 THEN RETURN jsonb_build_object('error','provider_mismatch'); END IF;
 IF j.status IN ('succeeded','failed','canceled') THEN
  IF j.status<>p_status THEN
   INSERT INTO shop.stripe_checkout_reconciliation(checkout_id,reported_status,reason)
    VALUES(checkout,'refund_'||p_status,'refund_terminal_conflict') ON CONFLICT DO NOTHING;
  END IF;
  RETURN jsonb_build_object('state',j.status);
 END IF;
 IF p_status='succeeded' THEN
  SELECT * INTO o FROM shop.demo_commerce_orders WHERE id=j.order_id FOR UPDATE;
  result_minor:=o.refunded_minor+j.amount_minor;
  IF o.payment_status NOT IN ('paid','partially_refunded') OR result_minor>(o.quote->>'totalMinor')::integer
  THEN
   INSERT INTO shop.stripe_checkout_reconciliation(checkout_id,reported_status,reason)
    VALUES(checkout,'refund_succeeded','refund_order_amount_conflict') ON CONFLICT DO NOTHING;
   RETURN jsonb_build_object('state','reconciliation_required');
  END IF;
 END IF;
 UPDATE shop.stripe_refund_jobs SET status=p_status,provider_id=p_refund,updated_at=clock_timestamp() WHERE id=p_job;
 IF p_status='succeeded' THEN
  next_state:=CASE WHEN result_minor=(o.quote->>'totalMinor')::integer THEN 'refunded' ELSE 'partially_refunded' END;
  UPDATE shop.demo_commerce_orders SET payment_status=next_state,refunded_minor=result_minor,updated_at=clock_timestamp() WHERE id=j.order_id;
  INSERT INTO shop.demo_commerce_ledger(order_id,kind,source,delta) VALUES(j.order_id,'refund',p_refund,-j.amount_minor);
  IF j.kind='return' THEN
   UPDATE shop.demo_commerce_returns SET status='approved',resolution=j.reason,resolved_at=clock_timestamp() WHERE id=j.return_id AND status='pending';
   IF NOT FOUND THEN RAISE EXCEPTION 'Return is no longer pending' USING ERRCODE='PT427'; END IF;
   INSERT INTO shop.demo_commerce_events(order_id,kind,actor_role) VALUES(j.order_id,'return_approved','system');
  ELSE
   UPDATE shop.demo_commerce_disputes SET status='resolved',resolved_at=clock_timestamp(),resolution=j.reason,settlement_decision='full_refund'
    WHERE order_id=j.order_id AND status='open';
   IF NOT FOUND THEN RAISE EXCEPTION 'Dispute is no longer open' USING ERRCODE='PT427'; END IF;
   INSERT INTO shop.demo_commerce_events(order_id,kind,actor_role) VALUES(j.order_id,'dispute_resolved','system');
  END IF;
 ELSIF p_status IN ('failed','canceled') THEN
  INSERT INTO shop.demo_commerce_events(order_id,kind,actor_role) VALUES(j.order_id,'stripe_refund_failed','system');
 END IF;
 RETURN jsonb_build_object('state',p_status);
END $$;
CREATE FUNCTION shop.stripe_sync_card_dispute(p_dispute text,p_intent text,p_status text) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE checkout uuid; existing text;
BEGIN
 IF coalesce(p_dispute,'')!~'^du_[A-Za-z0-9]{8,250}$' OR coalesce(p_intent,'')!~'^pi_[A-Za-z0-9]{8,250}$'
  OR p_status NOT IN ('warning_needs_response','warning_under_review','warning_closed','needs_response','under_review','won','lost','prevented')
 THEN RETURN jsonb_build_object('error','invalid'); END IF;
 SELECT checkout_id INTO checkout FROM shop.stripe_order_attempts WHERE payment_intent_id=p_intent AND provider_mode='sandbox' FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('ignored',true); END IF;
 SELECT status INTO existing FROM shop.stripe_card_disputes WHERE provider_id=p_dispute AND checkout_id=checkout FOR UPDATE;
 IF FOUND AND (existing=p_status OR existing IN ('won','lost','prevented')) THEN RETURN jsonb_build_object('state',existing); END IF;
 INSERT INTO shop.stripe_card_disputes(provider_id,checkout_id,status) VALUES(p_dispute,checkout,p_status)
 ON CONFLICT(provider_id) DO UPDATE SET status=EXCLUDED.status,updated_at=clock_timestamp()
 WHERE shop.stripe_card_disputes.checkout_id=EXCLUDED.checkout_id;
 IF NOT FOUND THEN RETURN jsonb_build_object('error','provider_mismatch'); END IF;
 INSERT INTO shop.demo_commerce_events(order_id,kind,actor_role)
 SELECT order_id,CASE WHEN existing IS NULL THEN 'stripe_card_dispute_opened' ELSE 'stripe_card_dispute_updated' END,'system'
 FROM shop.stripe_order_items WHERE checkout_id=checkout;
 RETURN jsonb_build_object('state',p_status);
END $$;

CREATE FUNCTION shop.stripe_order_aftercare(p_order uuid,p_role text) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE checkout uuid; order_scope boolean; p_mode text;
BEGIN
 SELECT m.checkout_id INTO checkout FROM shop.demo_commerce_orders o
  JOIN shop.stripe_order_items m ON m.order_id=o.id
 WHERE o.id=p_order AND CASE p_role WHEN 'buyer' THEN o.buyer_id=shop.storefront_actor()
  WHEN 'seller' THEN EXISTS(SELECT 1 FROM shop.seller_stores s WHERE s.id=o.store_id AND s.owner_id=shop.storefront_actor() AND s.status='approved')
  WHEN 'admin' THEN shop.storefront_founder(shop.storefront_actor()) ELSE false END;
 order_scope:=FOUND;
 IF NOT order_scope AND p_role='buyer' THEN
  SELECT checkout_id INTO checkout FROM shop.stripe_order_attempts WHERE checkout_id=p_order AND buyer_id=shop.storefront_actor();
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT provider_mode INTO p_mode FROM shop.stripe_order_attempts WHERE checkout_id=checkout;
  RETURN jsonb_build_object('mode',p_mode,'checkoutId',checkout,'refunds','[]'::jsonb,'cardDisputes','[]'::jsonb);
 END IF;
 IF NOT order_scope THEN RETURN NULL; END IF;
 SELECT provider_mode INTO p_mode FROM shop.stripe_order_attempts WHERE checkout_id=checkout;
 RETURN jsonb_build_object('mode',p_mode,'checkoutId',CASE WHEN p_role='buyer' THEN checkout END,
  'refunds',coalesce((SELECT jsonb_agg(jsonb_build_object('kind',kind,'returnId',return_id,'status',status,'updatedAt',updated_at,'decisionReason',CASE WHEN p_role='admin' THEN reason END) ORDER BY created_at DESC)
   FROM shop.stripe_refund_jobs WHERE order_id=p_order),'[]'::jsonb),
  'cardDisputes',coalesce((SELECT jsonb_agg(jsonb_build_object('status',status,'updatedAt',updated_at) ORDER BY updated_at DESC)
   FROM (SELECT status,updated_at FROM shop.stripe_card_disputes WHERE checkout_id=checkout ORDER BY updated_at DESC LIMIT 10) x),'[]'::jsonb));
END $$;

REVOKE EXECUTE ON FUNCTION shop.stripe_refund_job_snapshot(shop.stripe_refund_jobs),
 shop.stripe_prepare_refund(uuid,uuid,uuid,text,text),shop.stripe_read_refund_job(uuid),
 shop.stripe_protect_checkout(),shop.stripe_protect_return(),shop.stripe_protect_platform_dispute(),shop.stripe_block_legacy_settlement(),
 shop.stripe_apply_refund(uuid,text,text,text,integer,text),shop.stripe_sync_card_dispute(text,text,text),
 shop.stripe_order_aftercare(uuid,text) FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
GRANT EXECUTE ON FUNCTION shop.stripe_prepare_refund(uuid,uuid,uuid,text,text),shop.stripe_read_refund_job(uuid),
 shop.stripe_apply_refund(uuid,text,text,text,integer,text),shop.stripe_sync_card_dispute(text,text,text) TO eshop_owner_runtime;
GRANT EXECUTE ON FUNCTION shop.stripe_order_aftercare(uuid,text) TO eshop_public_app;
COMMIT;
