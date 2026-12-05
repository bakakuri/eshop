BEGIN;

CREATE TABLE shop.stripe_order_attempts (
 checkout_id uuid PRIMARY KEY,
 attempt_id uuid NOT NULL UNIQUE DEFAULT pg_catalog.gen_random_uuid(),
 buyer_id uuid NOT NULL REFERENCES shop.local_users(id) ON DELETE RESTRICT,
 provider_mode text NOT NULL CHECK (provider_mode IN ('sandbox','live')),
 amount_minor integer NOT NULL CHECK (amount_minor BETWEEN 1 AND 99999999),
 currency text NOT NULL CHECK (currency='GEL'),
 expires_at timestamptz NOT NULL,
 session_id text UNIQUE,
 payment_intent_id text UNIQUE,
 status text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved','paid','expired')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK (session_id IS NULL OR (provider_mode='sandbox' AND session_id~'^cs_test_[A-Za-z0-9]{10,250}$')
     OR (provider_mode='live' AND session_id~'^cs_live_[A-Za-z0-9]{10,250}$')),
 CHECK ((status='paid')=(payment_intent_id IS NOT NULL))
);
CREATE TABLE shop.stripe_order_items (
 checkout_id uuid NOT NULL REFERENCES shop.stripe_order_attempts(checkout_id) ON DELETE RESTRICT,
 order_id uuid PRIMARY KEY REFERENCES shop.demo_commerce_orders(id) ON DELETE RESTRICT
);
CREATE INDEX stripe_order_items_checkout ON shop.stripe_order_items(checkout_id,order_id);
CREATE TABLE shop.stripe_checkout_events (
 provider_mode text NOT NULL, event_id text NOT NULL, checkout_id uuid NOT NULL REFERENCES shop.stripe_order_attempts(checkout_id),
 PRIMARY KEY(provider_mode,event_id), received_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE shop.stripe_checkout_reconciliation (
 checkout_id uuid NOT NULL REFERENCES shop.stripe_order_attempts(checkout_id), reported_status text NOT NULL,
 reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(checkout_id,reported_status,reason)
);
ALTER TABLE shop.stripe_order_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.stripe_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.stripe_checkout_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.stripe_checkout_reconciliation ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.stripe_order_attempts,shop.stripe_order_items,shop.stripe_checkout_events,
 shop.stripe_checkout_reconciliation FROM PUBLIC,eshop_public_app,eshop_owner_runtime;

CREATE FUNCTION shop.stripe_reserve_order(p_checkout uuid,p_mode text) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=shop.storefront_actor(); total bigint; item_count int; child_ids uuid[]; expires timestamptz:=date_trunc('second',clock_timestamp())+interval '36 minutes';
BEGIN
 IF a IS NULL OR p_mode NOT IN ('sandbox','live') OR current_setting('eshop.local_checkout',true) IS DISTINCT FROM 'physical-v1' THEN
  RAISE EXCEPTION 'No verified physical checkout' USING ERRCODE='PT427'; END IF;
 SELECT array_agg(o.id ORDER BY o.id) INTO child_ids
 FROM shop.demo_commerce_orders o WHERE o.id=p_checkout OR o.id IN
  (SELECT m.order_id FROM shop.demo_marketplace_checkout_orders m
   JOIN shop.demo_marketplace_checkouts g ON g.id=m.checkout_id WHERE m.checkout_id=p_checkout AND g.buyer_id=a);
 IF child_ids IS NULL THEN RAISE EXCEPTION 'Checkout unavailable' USING ERRCODE='PT427'; END IF;
 PERFORM 1 FROM shop.demo_commerce_orders WHERE id=ANY(child_ids) ORDER BY id FOR UPDATE;
 SELECT count(*)::int,sum((quote->>'totalMinor')::bigint) INTO item_count,total
  FROM shop.demo_commerce_orders o WHERE o.id=ANY(child_ids) AND o.buyer_id=a
   AND o.payment_status='pending' AND o.fulfillment_status='unfulfilled'
   AND o.quote->>'inventoryMode'='physical-v1' AND o.quote->>'currency'='GEL'
   AND o.created_at>=transaction_timestamp()-interval '30 seconds'
   AND (o.quote->>'totalMinor')~'^[1-9][0-9]{0,7}$'
   AND EXISTS(SELECT 1 FROM shop.local_checkout_stock s WHERE s.order_id=o.id AND s.state='held');
 IF item_count<>cardinality(child_ids) OR total NOT BETWEEN 1 AND 99999999
 THEN RAISE EXCEPTION 'Invalid Stripe reservation' USING ERRCODE='PT427'; END IF;
 INSERT INTO shop.stripe_order_attempts(checkout_id,buyer_id,provider_mode,amount_minor,currency,expires_at)
  VALUES(p_checkout,a,p_mode,total,'GEL',expires);
 INSERT INTO shop.stripe_order_items(checkout_id,order_id) SELECT p_checkout,unnest(child_ids);
 -- Keep the physical reservation while the provider, webhook, and recovery
 -- reconcile. The expiration task excludes mapped orders regardless of deadline.
 UPDATE shop.demo_commerce_orders SET held_until=expires+interval '24 hours' WHERE id=ANY(child_ids);
END $$;

CREATE FUNCTION shop.stripe_attempt_fields(x shop.stripe_order_attempts) RETURNS jsonb
 LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('orderId',x.checkout_id,'attemptId',x.attempt_id,'providerMode',x.provider_mode,
  'amountMinor',x.amount_minor,'currency',x.currency,'expiresAt',x.expires_at,'sessionId',x.session_id,'state',x.status);
$$;
CREATE FUNCTION shop.stripe_read_buyer_attempt(p_checkout uuid) RETURNS jsonb
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT shop.stripe_attempt_fields(t) FROM shop.stripe_order_attempts t
 WHERE t.checkout_id=p_checkout AND t.buyer_id=shop.storefront_actor();
$$;
CREATE FUNCTION shop.stripe_read_provider_attempt(p_checkout uuid,p_attempt uuid) RETURNS jsonb
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT shop.stripe_attempt_fields(t) FROM shop.stripe_order_attempts t WHERE t.checkout_id=p_checkout AND t.attempt_id=p_attempt;
$$;
CREATE FUNCTION shop.stripe_bind_session(p_checkout uuid,p_attempt uuid,p_session text,p_expiry timestamptz) RETURNS boolean
 LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 WITH updated AS (
  UPDATE shop.stripe_order_attempts SET session_id=p_session WHERE checkout_id=p_checkout AND attempt_id=p_attempt
   AND status='reserved' AND expires_at=p_expiry AND (session_id IS NULL OR session_id=p_session) RETURNING 1
 )
 SELECT EXISTS(SELECT 1 FROM updated);
$$;

CREATE FUNCTION shop.stripe_protect_checkout() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE expected text;
BEGIN
 SELECT t.status INTO expected FROM shop.stripe_order_items m JOIN shop.stripe_order_attempts t USING(checkout_id) WHERE m.order_id=OLD.id;
 IF NOT FOUND THEN RETURN NEW; END IF;
 IF NEW.refunded_minor<>OLD.refunded_minor OR
  (NEW.payment_status<>OLD.payment_status AND (NEW.payment_status NOT IN ('paid','expired') OR NEW.payment_status<>expected))
 THEN RAISE EXCEPTION 'Stripe status not verified' USING ERRCODE='PT427'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER stripe_protect_checkout BEFORE UPDATE OF payment_status,refunded_minor ON shop.demo_commerce_orders
 FOR EACH ROW EXECUTE FUNCTION shop.stripe_protect_checkout();

CREATE OR REPLACE FUNCTION shop.expire_local_checkout_inventory() RETURNS integer
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE affected int;
BEGIN
 WITH due AS (
  SELECT id FROM shop.demo_commerce_orders o
   WHERE quote->>'inventoryMode'='physical-v1' AND payment_status IN ('pending','processing')
    AND held_until<=pg_catalog.clock_timestamp()
    AND NOT EXISTS(SELECT 1 FROM shop.stripe_order_items m WHERE m.order_id=o.id)
   ORDER BY held_until,id LIMIT 25 FOR UPDATE SKIP LOCKED
 ), expired AS (
  UPDATE shop.demo_commerce_orders o SET payment_status='expired',updated_at=pg_catalog.clock_timestamp()
    FROM due WHERE o.id=due.id RETURNING o.id
 )
 INSERT INTO shop.demo_commerce_events(order_id,kind,actor_role)
  SELECT id,'payment_expired','system' FROM expired;
 GET DIAGNOSTICS affected=ROW_COUNT;
 RETURN affected;
END $$;

CREATE FUNCTION shop.stripe_apply_provider_result(p_checkout uuid,p_attempt uuid,p_session text,p_state text,p_intent text,p_event text) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t shop.stripe_order_attempts%ROWTYPE; rec record;
BEGIN
 SELECT * INTO t FROM shop.stripe_order_attempts WHERE checkout_id=p_checkout AND attempt_id=p_attempt FOR UPDATE;
 IF NOT FOUND OR t.session_id IS NULL OR t.session_id<>p_session OR p_state IS NULL OR p_state NOT IN ('pending','paid','expired')
   OR (p_state='paid' AND coalesce(p_intent,'')!~'^pi_[A-Za-z0-9]{8,250}$') OR (p_state<>'paid' AND p_intent IS NOT NULL)
   OR (p_event IS NOT NULL AND p_event!~'^evt_[A-Za-z0-9]{8,250}$')
 THEN RAISE EXCEPTION 'Provider mapping mismatch' USING ERRCODE='PT427'; END IF;
 IF p_event IS NOT NULL THEN
  INSERT INTO shop.stripe_checkout_events(provider_mode,event_id,checkout_id) VALUES(t.provider_mode,p_event,p_checkout)
   ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN jsonb_build_object('duplicate',true,'state',CASE t.status WHEN 'reserved' THEN 'pending' ELSE t.status END); END IF;
 END IF;
 IF p_state='pending' OR p_state=t.status AND p_intent IS NOT DISTINCT FROM t.payment_intent_id
 THEN RETURN jsonb_build_object('state',CASE t.status WHEN 'reserved' THEN 'pending' ELSE t.status END); END IF;
 IF t.status<>'reserved' THEN
  INSERT INTO shop.stripe_checkout_reconciliation VALUES(p_checkout,p_state,'conflicting_terminal_state',clock_timestamp()) ON CONFLICT DO NOTHING;
  RETURN jsonb_build_object('state','reconciliation_required');
 END IF;
 PERFORM 1 FROM shop.demo_commerce_orders o JOIN shop.stripe_order_items m ON m.order_id=o.id
 WHERE m.checkout_id=p_checkout ORDER BY o.id FOR UPDATE OF o;
 IF EXISTS(SELECT 1 FROM shop.demo_commerce_orders o JOIN shop.stripe_order_items m ON m.order_id=o.id
   WHERE m.checkout_id=p_checkout AND (o.payment_status<>'pending' OR o.fulfillment_status<>'unfulfilled'))
 THEN
  INSERT INTO shop.stripe_checkout_reconciliation VALUES(p_checkout,p_state,'unexpected_order_state',clock_timestamp()) ON CONFLICT DO NOTHING;
  RETURN jsonb_build_object('state','reconciliation_required');
 END IF;
 UPDATE shop.stripe_order_attempts SET status=p_state,payment_intent_id=p_intent WHERE checkout_id=p_checkout;
 FOR rec IN SELECT o.id,o.quote FROM shop.demo_commerce_orders o JOIN shop.stripe_order_items m ON m.order_id=o.id
   WHERE m.checkout_id=p_checkout ORDER BY o.id
 LOOP
  UPDATE shop.demo_commerce_orders SET payment_status=p_state,updated_at=clock_timestamp(),check_after=NULL WHERE id=rec.id;
  INSERT INTO shop.demo_commerce_events(order_id,kind,actor_role) VALUES(rec.id,'payment_'||p_state,'system');
  IF p_state='paid' THEN
   INSERT INTO shop.demo_commerce_ledger(order_id,kind,source,delta)
    VALUES(rec.id,'capture','stripe_checkout',(rec.quote->>'totalMinor')::integer);
  END IF;
 END LOOP;
 RETURN jsonb_build_object('state',p_state);
END $$;

REVOKE EXECUTE ON FUNCTION shop.stripe_reserve_order(uuid,text),shop.stripe_attempt_fields(shop.stripe_order_attempts),
 shop.stripe_read_buyer_attempt(uuid),shop.stripe_read_provider_attempt(uuid,uuid),shop.stripe_bind_session(uuid,uuid,text,timestamptz),
 shop.stripe_protect_checkout(),shop.stripe_apply_provider_result(uuid,uuid,text,text,text,text)
 FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
GRANT EXECUTE ON FUNCTION shop.stripe_reserve_order(uuid,text),shop.stripe_read_buyer_attempt(uuid) TO eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.stripe_read_provider_attempt(uuid,uuid),shop.stripe_bind_session(uuid,uuid,text,timestamptz),
 shop.stripe_apply_provider_result(uuid,uuid,text,text,text,text) TO eshop_owner_runtime;
COMMIT;
