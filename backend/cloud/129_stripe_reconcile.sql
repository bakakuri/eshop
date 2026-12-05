BEGIN;

ALTER TABLE shop.stripe_order_attempts
 ADD COLUMN reconcile_after timestamptz NOT NULL DEFAULT (clock_timestamp()+interval '2 minutes'),
 ADD COLUMN reconcile_lease uuid, ADD COLUMN reconcile_lease_until timestamptz,
 ADD COLUMN reconcile_failures integer NOT NULL DEFAULT 0,
 ADD COLUMN dispute_after timestamptz NOT NULL DEFAULT (clock_timestamp()+interval '1 day'),
 ADD COLUMN dispute_lease uuid, ADD COLUMN dispute_lease_until timestamptz,
 ADD COLUMN dispute_failures integer NOT NULL DEFAULT 0;
ALTER TABLE shop.stripe_refund_jobs
 ADD COLUMN reconcile_after timestamptz NOT NULL DEFAULT (clock_timestamp()+interval '2 minutes'),
 ADD COLUMN reconcile_lease uuid, ADD COLUMN reconcile_lease_until timestamptz,
 ADD COLUMN reconcile_failures integer NOT NULL DEFAULT 0;
CREATE INDEX stripe_due_orders ON shop.stripe_order_attempts(reconcile_after,checkout_id) WHERE status='reserved';
CREATE INDEX stripe_due_refunds ON shop.stripe_refund_jobs(reconcile_after,id) WHERE status IN ('queued','pending','requires_action');
CREATE INDEX stripe_due_disputes ON shop.stripe_order_attempts(dispute_after,checkout_id) WHERE status='paid';

CREATE FUNCTION shop.stripe_claim_reconcile(p_kind text,p_mode text,p_limit integer) RETURNS SETOF jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 -- No worker can reconcile production orders at this stage.
 IF p_mode IS DISTINCT FROM 'sandbox' OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 10 THEN
  RAISE EXCEPTION 'Invalid Stripe work claim' USING ERRCODE='PT427'; END IF;
 IF p_kind='checkout' THEN
  RETURN QUERY WITH candidates AS (
   SELECT checkout_id FROM shop.stripe_order_attempts
   WHERE provider_mode=p_mode AND status='reserved' AND reconcile_after<=clock_timestamp()
    AND (reconcile_lease_until IS NULL OR reconcile_lease_until<=clock_timestamp())
   ORDER BY reconcile_after,checkout_id LIMIT p_limit FOR UPDATE SKIP LOCKED
  ), claimed AS (
   UPDATE shop.stripe_order_attempts t SET reconcile_lease=pg_catalog.gen_random_uuid(),reconcile_lease_until=clock_timestamp()+interval '3 minutes'
   FROM candidates c WHERE t.checkout_id=c.checkout_id RETURNING t.*
  )
  SELECT shop.stripe_attempt_fields(t0)||jsonb_build_object('lease',x.reconcile_lease,'createdAt',x.created_at,'failures',x.reconcile_failures)
  FROM claimed x JOIN shop.stripe_order_attempts t0 USING(checkout_id);
 ELSIF p_kind='refund' THEN
  RETURN QUERY WITH candidates AS (
   SELECT j.id FROM shop.stripe_refund_jobs j JOIN shop.stripe_order_items m ON m.order_id=j.order_id
   JOIN shop.stripe_order_attempts t USING(checkout_id)
   WHERE t.provider_mode=p_mode AND j.status IN ('queued','pending','requires_action') AND j.reconcile_after<=clock_timestamp()
    AND (j.reconcile_lease_until IS NULL OR j.reconcile_lease_until<=clock_timestamp())
   ORDER BY j.reconcile_after,j.id LIMIT p_limit FOR UPDATE OF j SKIP LOCKED
  ), claimed AS (
   UPDATE shop.stripe_refund_jobs j SET reconcile_lease=pg_catalog.gen_random_uuid(),reconcile_lease_until=clock_timestamp()+interval '3 minutes'
   FROM candidates c WHERE j.id=c.id RETURNING j.*
  )
  SELECT shop.stripe_refund_job_snapshot(j0)||jsonb_build_object('lease',x.reconcile_lease,'createdAt',x.created_at,'failures',x.reconcile_failures)
  FROM claimed x JOIN shop.stripe_refund_jobs j0 USING(id);
 ELSIF p_kind='dispute' THEN
  RETURN QUERY WITH candidates AS (
   SELECT checkout_id FROM shop.stripe_order_attempts
   WHERE provider_mode=p_mode AND status='paid' AND payment_intent_id IS NOT NULL AND dispute_after<=clock_timestamp()
    AND (created_at>=clock_timestamp()-interval '180 days' OR EXISTS(
     SELECT 1 FROM shop.stripe_card_disputes d WHERE d.checkout_id=stripe_order_attempts.checkout_id
      AND d.status NOT IN ('warning_closed','won','lost','prevented')))
    AND (dispute_lease_until IS NULL OR dispute_lease_until<=clock_timestamp())
   ORDER BY dispute_after,checkout_id LIMIT p_limit FOR UPDATE SKIP LOCKED
  ), claimed AS (
   UPDATE shop.stripe_order_attempts t SET dispute_lease=pg_catalog.gen_random_uuid(),dispute_lease_until=clock_timestamp()+interval '3 minutes'
   FROM candidates c WHERE t.checkout_id=c.checkout_id RETURNING t.*
  ) SELECT jsonb_build_object('orderId',x.checkout_id,'paymentIntentId',x.payment_intent_id,
    'lease',x.dispute_lease,'createdAt',x.created_at,'failures',x.dispute_failures) FROM claimed x;
 ELSE RAISE EXCEPTION 'Unknown Stripe work kind' USING ERRCODE='PT427'; END IF;
END $$;

CREATE FUNCTION shop.stripe_finish_reconcile(p_kind text,p_id uuid,p_lease uuid,p_outcome text) RETURNS boolean
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE checkout uuid; tries integer; label text; delay_minutes integer;
BEGIN
 IF p_outcome IS NULL OR p_outcome NOT IN ('checked','not_visible','provider_error','mismatch','permission_denied') THEN
  RAISE EXCEPTION 'Invalid Stripe reconciliation outcome' USING ERRCODE='PT427'; END IF;
 IF p_kind='refund' THEN
  SELECT m.checkout_id INTO checkout FROM shop.stripe_refund_jobs j JOIN shop.stripe_order_items m ON m.order_id=j.order_id WHERE j.id=p_id;
  IF NOT FOUND THEN RETURN false; END IF;
  PERFORM 1 FROM shop.stripe_order_attempts WHERE checkout_id=checkout FOR UPDATE;
  SELECT j.reconcile_failures INTO tries FROM shop.stripe_refund_jobs j
   WHERE j.id=p_id AND j.reconcile_lease=p_lease AND j.reconcile_lease_until>clock_timestamp() FOR UPDATE;
 ELSE
  SELECT checkout_id,CASE p_kind WHEN 'checkout' THEN reconcile_failures ELSE dispute_failures END INTO checkout,tries
  FROM shop.stripe_order_attempts WHERE checkout_id=p_id AND
   ((p_kind='checkout' AND reconcile_lease=p_lease AND reconcile_lease_until>clock_timestamp())
    OR (p_kind='dispute' AND dispute_lease=p_lease AND dispute_lease_until>clock_timestamp())) FOR UPDATE;
 END IF;
 IF NOT FOUND THEN RETURN false; END IF;
 tries:=CASE WHEN p_outcome='checked' THEN 0 ELSE least(tries+1,20) END;
 delay_minutes:=CASE
  WHEN p_outcome='permission_denied' THEN 360
  WHEN p_kind='dispute' AND p_outcome='checked' THEN 1440
  WHEN p_outcome='checked' THEN 3
  ELSE least(240,3*(1 << least(tries,6))) END;
 IF p_kind='refund' THEN
  UPDATE shop.stripe_refund_jobs SET reconcile_after=clock_timestamp()+make_interval(mins=>delay_minutes),
   reconcile_lease=NULL,reconcile_lease_until=NULL,reconcile_failures=tries WHERE id=p_id;
 ELSIF p_kind='checkout' THEN
  UPDATE shop.stripe_order_attempts SET reconcile_after=clock_timestamp()+make_interval(mins=>delay_minutes),
   reconcile_lease=NULL,reconcile_lease_until=NULL,reconcile_failures=tries WHERE checkout_id=p_id;
 ELSE
  UPDATE shop.stripe_order_attempts SET dispute_after=clock_timestamp()+make_interval(mins=>delay_minutes),
   dispute_lease=NULL,dispute_lease_until=NULL,dispute_failures=tries WHERE checkout_id=p_id;
 END IF;
 IF p_outcome='mismatch' OR p_outcome='permission_denied' OR tries>=3 THEN
  label:=CASE p_outcome WHEN 'mismatch' THEN 'worker_object_mismatch' WHEN 'permission_denied' THEN 'worker_provider_permissions'
   WHEN 'not_visible' THEN 'worker_provider_object_unlocated' ELSE 'worker_provider_unavailable' END;
  INSERT INTO shop.stripe_checkout_reconciliation(checkout_id,reported_status,reason)
    VALUES(checkout,p_kind||'_check',label) ON CONFLICT DO NOTHING;
 END IF;
 RETURN true;
END $$;

REVOKE EXECUTE ON FUNCTION shop.stripe_claim_reconcile(text,text,integer),shop.stripe_finish_reconcile(text,uuid,uuid,text) FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
GRANT EXECUTE ON FUNCTION shop.stripe_claim_reconcile(text,text,integer),shop.stripe_finish_reconcile(text,uuid,uuid,text) TO eshop_owner_runtime;
COMMIT;
