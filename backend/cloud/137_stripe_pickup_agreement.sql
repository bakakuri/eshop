BEGIN;

-- An explicitly configured pilot. Historic and unrelated shops retain their
-- existing fulfillment flows. A paid order snapshots this policy once.
CREATE TABLE shop.stripe_pickup_pilots(
 store_id uuid PRIMARY KEY REFERENCES shop.seller_stores(id) ON DELETE CASCADE
);
INSERT INTO shop.stripe_pickup_pilots(store_id)
 SELECT id FROM shop.seller_stores WHERE id='3168a7a4-b787-4401-adb8-eade9c4ba79c' AND status='approved';

CREATE TABLE shop.stripe_pickup_agreements(
 order_id uuid PRIMARY KEY REFERENCES shop.stripe_order_items(order_id) ON DELETE CASCADE,
 deadline_at timestamptz NOT NULL,
 revision uuid,
 proposed_by text CHECK(proposed_by IN ('buyer','seller')),
 appointment_at timestamptz,
 meeting_location text CHECK(length(meeting_location) BETWEEN 5 AND 180),
 confirmed_at timestamptz,
 reminded_at timestamptz,
 CHECK((revision IS NULL)=(appointment_at IS NULL) AND (revision IS NULL)=(proposed_by IS NULL)
   AND (revision IS NULL)=(meeting_location IS NULL) AND (revision IS NOT NULL OR confirmed_at IS NULL))
);
CREATE INDEX stripe_pickup_pending_deadline_idx ON shop.stripe_pickup_agreements(deadline_at,order_id)
 WHERE reminded_at IS NULL;
ALTER TABLE shop.stripe_pickup_pilots ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.stripe_pickup_agreements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.stripe_pickup_pilots,shop.stripe_pickup_agreements FROM PUBLIC,eshop_public_app,eshop_owner_runtime;

CREATE FUNCTION shop.stripe_pickup_snapshot() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
BEGIN
 IF NEW.kind='payment_paid' AND NEW.actor_role='system' THEN
  INSERT INTO shop.stripe_pickup_agreements(order_id,deadline_at)
   SELECT o.id,NEW.at+interval '24 hours' FROM shop.demo_commerce_orders o
   JOIN shop.stripe_pickup_pilots p ON p.store_id=o.store_id
   JOIN shop.stripe_order_items i ON i.order_id=o.id
   JOIN shop.stripe_order_attempts t USING(checkout_id)
   WHERE o.id=NEW.order_id AND o.quote->>'delivery'='pickup' AND t.status='paid'
   ON CONFLICT (order_id) DO NOTHING;
 ELSIF NEW.kind='fulfillment_delivered' AND
  EXISTS(SELECT 1 FROM shop.stripe_pickup_agreements p WHERE p.order_id=NEW.order_id) THEN
  -- Record the authorized buyer's handover proof after the delivery event, in
  -- the same transaction, even if an older client called the shared engine.
  IF NEW.actor_role<>'buyer' THEN
   RAISE EXCEPTION 'Pickup handover requires buyer receipt' USING ERRCODE='PT432';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM shop.demo_commerce_events e WHERE e.order_id=NEW.order_id AND e.kind='receipt_confirmed') THEN
   INSERT INTO shop.demo_commerce_events(order_id,kind,actor_role) VALUES(NEW.order_id,'receipt_confirmed','buyer');
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER stripe_pickup_snapshot AFTER INSERT ON shop.demo_commerce_events
 FOR EACH ROW EXECUTE FUNCTION shop.stripe_pickup_snapshot();

CREATE FUNCTION shop.stripe_pickup_access(p_order uuid,p_role text) RETURNS boolean
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$
 SELECT EXISTS(SELECT 1 FROM shop.demo_commerce_orders o
  JOIN shop.local_users u ON u.id=shop.storefront_actor() AND NOT u.blocked
  WHERE o.id=p_order AND o.payment_status IN ('paid','partially_refunded','refunded') AND
   CASE p_role WHEN 'buyer' THEN o.buyer_id=u.id
   WHEN 'seller' THEN EXISTS(SELECT 1 FROM shop.seller_stores s WHERE s.id=o.store_id AND s.owner_id=u.id AND s.status='approved')
   WHEN 'admin' THEN shop.storefront_founder(u.id) ELSE false END);
$$;

CREATE FUNCTION shop.stripe_pickup_view(p_order uuid,p_role text,p_detail boolean) RETURNS jsonb
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT jsonb_build_object('deadlineAt',p.deadline_at,'state',CASE
   WHEN o.fulfillment_status='delivered' THEN 'received'
   WHEN o.payment_status='refunded' OR o.fulfillment_status='cancelled' THEN 'closed'
   WHEN p.confirmed_at IS NOT NULL AND p.appointment_at>=statement_timestamp() THEN 'confirmed'
   WHEN p.confirmed_at IS NOT NULL OR p.deadline_at<=statement_timestamp() THEN 'overdue'
   WHEN p.revision IS NULL THEN 'awaiting_proposal' ELSE 'awaiting_confirmation' END)
  || CASE WHEN p_detail THEN jsonb_build_object('revision',p.revision,'proposedBy',p.proposed_by,
      'appointmentAt',p.appointment_at,'confirmedAt',p.confirmed_at)
      || CASE WHEN p_role IN ('buyer','seller') THEN jsonb_build_object('location',p.meeting_location) ELSE '{}'::jsonb END
     ELSE '{}'::jsonb END
 FROM shop.stripe_pickup_agreements p JOIN shop.demo_commerce_orders o ON o.id=p.order_id
 WHERE p.order_id=p_order AND shop.stripe_pickup_access(p_order,p_role);
$$;

CREATE FUNCTION shop.stripe_pickup_change(p_order uuid,p_role text,p_action text,p_data jsonb) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE o shop.demo_commerce_orders%ROWTYPE; p shop.stripe_pickup_agreements%ROWTYPE;
 time_at timestamptz; at_now timestamptz; place text; rev uuid; kind text;
BEGIN
 IF p_role IS NULL OR p_role NOT IN ('buyer','seller') OR NOT shop.stripe_pickup_access(p_order,p_role)
 THEN RETURN jsonb_build_object('error','not_found'); END IF;
 SELECT * INTO o FROM shop.demo_commerce_orders WHERE id=p_order FOR UPDATE;
 SELECT * INTO p FROM shop.stripe_pickup_agreements WHERE order_id=p_order;
 IF NOT FOUND THEN RETURN jsonb_build_object('error','not_found'); END IF;
 at_now:=clock_timestamp();
 IF o.payment_status NOT IN ('paid','partially_refunded') OR o.fulfillment_status NOT IN ('unfulfilled','preparing','shipped') OR
    NOT shop.stripe_pickup_access(p_order,p_role) OR (p_role='seller' AND o.buyer_id=shop.storefront_actor()) OR
    EXISTS(SELECT 1 FROM shop.demo_commerce_disputes d WHERE d.order_id=p_order AND d.status='open') OR
    EXISTS(SELECT 1 FROM shop.demo_commerce_returns r WHERE r.order_id=p_order AND r.status='pending')
 THEN RETURN jsonb_build_object('error','conflict'); END IF;
 BEGIN
  rev:=nullif(p_data->>'revision','')::uuid;
  IF p.revision IS DISTINCT FROM rev THEN RETURN jsonb_build_object('error','pickup_changed'); END IF;
  IF p_action='pickup_propose' THEN
   IF (p_data->>'appointmentAt') IS NULL OR (p_data->>'appointmentAt') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\+04:00$'
   THEN RETURN jsonb_build_object('error','invalid'); END IF;
   time_at:=(p_data->>'appointmentAt')::timestamptz;
   place:=btrim(coalesce(p_data->>'location',''));
   IF length(place) NOT BETWEEN 5 AND 180 OR place~'[[:cntrl:]]'
   THEN RETURN jsonb_build_object('error','invalid'); END IF;
   -- Once the original commitment is missed, a newly accepted time may
   -- recover the order. The original deadline itself is never rewritten.
   IF time_at<=at_now OR time_at>(CASE WHEN at_now<p.deadline_at THEN p.deadline_at ELSE at_now+interval '24 hours' END)
   THEN RETURN jsonb_build_object('error','pickup_time'); END IF;
   IF p.appointment_at=time_at AND p.meeting_location=place THEN RETURN '{}'::jsonb; END IF;
   UPDATE shop.stripe_pickup_agreements SET revision=gen_random_uuid(),proposed_by=p_role,appointment_at=time_at,
     meeting_location=place,confirmed_at=NULL WHERE order_id=p_order;
   kind:='pickup_proposed';
  ELSIF p_action='pickup_confirm' THEN
   IF p.revision IS NULL OR p.proposed_by=p_role OR p.appointment_at<=at_now
   THEN RETURN jsonb_build_object('error','pickup_changed'); END IF;
   IF p.confirmed_at IS NOT NULL THEN RETURN '{}'::jsonb; END IF;
   UPDATE shop.stripe_pickup_agreements SET confirmed_at=at_now WHERE order_id=p_order;
   kind:='pickup_confirmed';
  ELSE RETURN jsonb_build_object('error','invalid'); END IF;
 EXCEPTION WHEN invalid_text_representation OR invalid_datetime_format OR datetime_field_overflow
  THEN RETURN jsonb_build_object('error','invalid');
 END;
 -- No location is copied into the shared timeline, founder tools or notices.
 INSERT INTO shop.demo_commerce_events(order_id,kind,actor_role) VALUES(p_order,kind,p_role);
 UPDATE shop.demo_commerce_orders SET updated_at=at_now WHERE id=p_order;
 RETURN '{}'::jsonb;
END $$;

CREATE FUNCTION shop.stripe_pickup_handover_guard() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
BEGIN
 IF NEW.fulfillment_status='delivered' AND OLD.fulfillment_status IS DISTINCT FROM 'delivered'
   AND EXISTS(SELECT 1 FROM shop.stripe_pickup_agreements p WHERE p.order_id=OLD.id)
   AND (NOT shop.stripe_pickup_access(OLD.id,'buyer') OR
    NOT EXISTS(SELECT 1 FROM shop.stripe_pickup_agreements p WHERE p.order_id=OLD.id AND p.confirmed_at IS NOT NULL) OR
    EXISTS(SELECT 1 FROM shop.demo_commerce_disputes d WHERE d.order_id=OLD.id AND d.status='open') OR
    EXISTS(SELECT 1 FROM shop.demo_commerce_returns r WHERE r.order_id=OLD.id AND r.status='pending'))
 THEN RAISE EXCEPTION 'Pickup handover requires buyer receipt and an agreed appointment' USING ERRCODE='PT432'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER stripe_pickup_handover_guard BEFORE UPDATE OF fulfillment_status ON shop.demo_commerce_orders
 FOR EACH ROW EXECUTE FUNCTION shop.stripe_pickup_handover_guard();

-- On first participant inbox visit after the deadline, create exactly one
-- private reminder. No background job, messages, cancellation or status writes.
CREATE FUNCTION shop.stripe_pickup_remind() RETURNS void
 LANGUAGE sql SECURITY DEFINER SET search_path=''
AS $$
 WITH due AS MATERIALIZED (
  SELECT p.order_id FROM shop.stripe_pickup_agreements p
   JOIN shop.demo_commerce_orders o ON o.id=p.order_id
  WHERE p.reminded_at IS NULL AND p.deadline_at<=statement_timestamp()
   AND (p.confirmed_at IS NULL OR p.appointment_at<=statement_timestamp())
   AND o.payment_status IN ('paid','partially_refunded') AND o.fulfillment_status IN ('unfulfilled','preparing','shipped')
   AND (shop.stripe_pickup_access(o.id,'buyer') OR shop.stripe_pickup_access(o.id,'seller'))
  ORDER BY p.deadline_at,o.id LIMIT 25 FOR UPDATE OF o SKIP LOCKED
 ), marked AS (
  UPDATE shop.stripe_pickup_agreements p SET reminded_at=clock_timestamp()
   FROM due WHERE due.order_id=p.order_id AND p.reminded_at IS NULL
  RETURNING p.order_id
 )
 INSERT INTO shop.demo_commerce_events(order_id,kind,actor_role)
  SELECT m.order_id,'pickup_overdue','system' FROM marked m;
$$;

REVOKE EXECUTE ON FUNCTION shop.stripe_pickup_snapshot(),shop.stripe_pickup_access(uuid,text),
 shop.stripe_pickup_view(uuid,text,boolean),shop.stripe_pickup_change(uuid,text,text,jsonb),
 shop.stripe_pickup_handover_guard(),shop.stripe_pickup_remind() FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
GRANT EXECUTE ON FUNCTION shop.stripe_pickup_view(uuid,text,boolean),
 shop.stripe_pickup_change(uuid,text,text,jsonb),shop.stripe_pickup_remind() TO eshop_public_app;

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
    WHEN e.kind IN ('pickup_proposed','pickup_confirmed','pickup_overdue')
      AND o.payment_status IN ('paid','partially_refunded')
      AND EXISTS(SELECT 1 FROM shop.stripe_pickup_agreements p WHERE p.order_id=o.id)
      THEN CASE WHEN o.buyer_id=a AND e.actor_role<>'buyer' THEN 'buyer'
       WHEN s.owner_id=a AND s.status='approved' AND e.actor_role<>'seller' THEN 'seller' ELSE NULL END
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
  WHERE e.kind IN ('message','pickup_proposed','pickup_confirmed','pickup_overdue','payment_paid','fulfillment_shipped','fulfillment_delivered','return_requested','return_approved','return_rejected','dispute_opened','dispute_resolved')
    AND (o.buyer_id=a OR s.owner_id=a AND s.status='approved' OR f)
    AND (requested_event IS NULL OR e.seq=requested_event)
    AND e.at>=statement_timestamp()-interval '90 days'
 )
 SELECT v.seq,v.order_id,v.notice_role,v.kind,v.at,r.event_id IS NOT NULL
 FROM visible v LEFT JOIN shop.demo_order_notice_reads r ON r.event_id=v.seq AND r.actor_id=a WHERE v.notice_role IS NOT NULL;
$$;
REVOKE ALL ON FUNCTION shop.demo_order_visible_notices(uuid,boolean,bigint) FROM PUBLIC,eshop_public_app;

COMMIT;
