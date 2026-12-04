BEGIN;
CREATE TABLE shop.purchase_pickup_slots (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 store_id uuid NOT NULL REFERENCES shop.seller_stores(id) ON DELETE CASCADE,
 location text NOT NULL CHECK(length(btrim(location)) BETWEEN 1 AND 160),
 spot_address text NOT NULL CHECK(length(btrim(spot_address)) BETWEEN 1 AND 220),
 starts_at timestamptz NOT NULL,
 ends_at timestamptz NOT NULL CHECK(ends_at>starts_at AND ends_at<=starts_at+interval '8 hours'),
 enabled boolean NOT NULL DEFAULT true
);
CREATE INDEX purchase_pickup_store_time ON shop.purchase_pickup_slots(store_id,starts_at,id);
CREATE TABLE shop.purchase_pickup_bookings (
 thread_id uuid PRIMARY KEY REFERENCES shop.purchase_chat_threads(id) ON DELETE CASCADE,
 slot_id uuid NOT NULL REFERENCES shop.purchase_pickup_slots(id) ON DELETE RESTRICT,
 status text NOT NULL CHECK(status IN ('pending','confirmed','rejected','withdrawn')),
 changed_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE UNIQUE INDEX purchase_pickup_one_confirmed ON shop.purchase_pickup_bookings(slot_id) WHERE status='confirmed';
ALTER TABLE shop.purchase_pickup_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.purchase_pickup_bookings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.purchase_pickup_slots, shop.purchase_pickup_bookings FROM PUBLIC, eshop_public_app;

CREATE FUNCTION shop.purchase_pickup(p_action text, p_thread uuid DEFAULT NULL, p_slot uuid DEFAULT NULL, p_data jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 actor uuid := shop.purchase_chat_actor();
 t shop.purchase_chat_threads%ROWTYPE;
 slot shop.purchase_pickup_slots%ROWTYPE;
 booking shop.purchase_pickup_bookings%ROWTYPE;
 owned uuid;
 from_at timestamptz;
 to_at timestamptz;
 label text;
 address text;
 new_state text;
 events text;
 choices jsonb := '[]'::jsonb;
 details jsonb;
 can_book boolean := false;
BEGIN
 IF actor IS NULL OR NOT EXISTS(SELECT 1 FROM shop.local_users WHERE id=actor AND NOT blocked)
 THEN RETURN jsonb_build_object('error','unauthorized'); END IF;
 IF p_action IN ('manage','publish','remove') THEN
  SELECT s.id INTO owned FROM shop.seller_stores s
  WHERE s.owner_id=actor AND shop.purchase_chat_store_active(s.id,actor) ORDER BY s.id LIMIT 1;
  IF owned IS NULL THEN RETURN jsonb_build_object('error','forbidden'); END IF;
  IF p_action='publish' THEN
   label:=btrim(p_data->>'location');address:=btrim(p_data->>'address');
   BEGIN from_at:=(p_data->>'startsAt')::timestamptz;to_at:=(p_data->>'endsAt')::timestamptz;
   EXCEPTION WHEN data_exception THEN RETURN jsonb_build_object('error','invalid_pickup_slot'); END;
   IF label IS NULL OR address IS NULL OR length(label) NOT BETWEEN 1 AND 160 OR length(address) NOT BETWEEN 1 AND 220
    OR from_at IS NULL OR to_at IS NULL OR from_at<=statement_timestamp() OR from_at>statement_timestamp()+interval '90 days'
    OR to_at<=from_at OR to_at>from_at+interval '8 hours'
   THEN RETURN jsonb_build_object('error','invalid_pickup_slot'); END IF;
   PERFORM pg_advisory_xact_lock(hashtextextended('purchase_pickup:'||owned::text,0));
   IF (SELECT count(*) FROM shop.purchase_pickup_slots WHERE store_id=owned AND enabled AND starts_at>statement_timestamp())>=60
   THEN RETURN jsonb_build_object('error','pickup_limit'); END IF;
   IF EXISTS(SELECT 1 FROM shop.purchase_pickup_slots WHERE store_id=owned AND enabled AND lower(spot_address)=lower(address)
    AND starts_at<to_at AND ends_at>from_at) THEN RETURN jsonb_build_object('error','pickup_overlap'); END IF;
   INSERT INTO shop.purchase_pickup_slots(store_id,location,spot_address,starts_at,ends_at) VALUES(owned,label,address,from_at,to_at);
  ELSIF p_action='remove' THEN
   SELECT * INTO slot FROM shop.purchase_pickup_slots WHERE id=p_slot AND store_id=owned AND enabled FOR UPDATE;
   IF NOT FOUND THEN RETURN jsonb_build_object('error','pickup_not_found'); END IF;
   IF EXISTS(SELECT 1 FROM shop.purchase_pickup_bookings WHERE slot_id=p_slot AND status IN ('pending','confirmed'))
   THEN RETURN jsonb_build_object('error','pickup_slot_in_use'); END IF;
   UPDATE shop.purchase_pickup_slots SET enabled=false WHERE id=slot.id;
  END IF;
  SELECT coalesce(jsonb_agg(d),'[]'::jsonb) INTO choices FROM (
   SELECT a.id,a.location,a.spot_address AS address,a.starts_at AS "startsAt",a.ends_at AS "endsAt",
    EXISTS(SELECT 1 FROM shop.purchase_pickup_bookings b WHERE b.slot_id=a.id AND b.status IN ('pending','confirmed')) AS "inUse"
   FROM shop.purchase_pickup_slots a WHERE a.store_id=owned AND a.enabled AND a.ends_at>statement_timestamp()
   ORDER BY a.starts_at,a.id LIMIT 60
  ) d;
  RETURN jsonb_build_object('slots',choices);
 END IF;

 IF p_action='view' THEN
  SELECT * INTO t FROM shop.purchase_chat_threads WHERE id=p_thread;
 ELSE
  SELECT * INTO t FROM shop.purchase_chat_threads WHERE id=p_thread FOR UPDATE;
 END IF;
 IF t.id IS NULL OR NOT shop.purchase_chat_visible(t.buyer_id,t.seller_id,t.founder_id,t.store_id) THEN
  RETURN jsonb_build_object('error','pickup_not_found'); END IF;
 can_book:=t.milestone NOT IN ('shipped','delivered')
  AND shop.purchase_chat_can_reply(t.buyer_id,t.seller_id,t.founder_id,t.store_id)
  AND NOT EXISTS(SELECT 1 FROM shop.purchase_chat_closures x WHERE x.thread_id=t.id)
  AND NOT EXISTS(SELECT 1 FROM shop.purchase_chat_commerce c WHERE c.thread_id=t.id AND c.cancellation->>'status' IN ('approved','pending'));
 IF p_action<>'view' THEN
  IF NOT can_book THEN RETURN jsonb_build_object('error','pickup_unavailable'); END IF;
  SELECT * INTO booking FROM shop.purchase_pickup_bookings WHERE thread_id=t.id;
  IF p_action='request' AND actor=t.buyer_id THEN
   IF booking.status IN ('pending','confirmed') THEN RETURN jsonb_build_object('error','pickup_already_requested'); END IF;
   SELECT * INTO slot FROM shop.purchase_pickup_slots WHERE id=p_slot AND store_id=t.store_id AND enabled FOR UPDATE;
   IF NOT FOUND OR slot.starts_at<=statement_timestamp() OR EXISTS(SELECT 1 FROM shop.purchase_pickup_bookings WHERE slot_id=p_slot AND status='confirmed') THEN
     RETURN jsonb_build_object('error','pickup_unavailable');
   END IF;
   INSERT INTO shop.purchase_pickup_bookings(thread_id,slot_id,status) VALUES(t.id,p_slot,'pending')
   ON CONFLICT(thread_id) DO UPDATE SET slot_id=excluded.slot_id,status='pending',changed_at=statement_timestamp();
   events:='მყიდველმა ადგილზე გატანის დრო მოითხოვა.';
  ELSIF p_action IN ('confirm','reject','withdraw') THEN
   IF booking.slot_id IS NULL OR booking.status<>'pending' OR booking.slot_id IS DISTINCT FROM p_slot
   THEN RETURN jsonb_build_object('error','pickup_not_pending'); END IF;
   IF p_action='withdraw' AND actor=t.buyer_id THEN
    new_state:='withdrawn';events:='მყიდველმა ადგილზე გატანის მოთხოვნა გააუქმა.';
   ELSIF p_action IN ('confirm','reject') AND actor=t.seller_id AND shop.purchase_chat_store_active(t.store_id,t.seller_id) THEN
    IF p_action='confirm' THEN
     SELECT * INTO slot FROM shop.purchase_pickup_slots WHERE id=booking.slot_id AND store_id=t.store_id AND enabled FOR UPDATE;
     IF NOT FOUND OR slot.starts_at<=statement_timestamp() OR EXISTS(SELECT 1 FROM shop.purchase_pickup_bookings WHERE slot_id=slot.id AND status='confirmed') THEN
      RETURN jsonb_build_object('error','pickup_unavailable');
     END IF;
     new_state:='confirmed';events:='გამყიდველმა ადგილზე გატანის დრო დაადასტურა.';
    ELSE new_state:='rejected';events:='გამყიდველმა ადგილზე გატანის დრო არ დაადასტურა.'; END IF;
   ELSE RETURN jsonb_build_object('error','forbidden'); END IF;
   UPDATE shop.purchase_pickup_bookings SET status=new_state,changed_at=statement_timestamp() WHERE thread_id=t.id;
  ELSE RETURN jsonb_build_object('error','forbidden'); END IF;
  INSERT INTO shop.purchase_chat_messages(thread_id,sender_id,body,commerce_event) VALUES(t.id,actor,events,'pickup');
  UPDATE shop.purchase_chat_threads SET updated_at=statement_timestamp() WHERE id=t.id;
 END IF;
 SELECT jsonb_build_object('id',s.id,'location',s.location,'address',s.spot_address,'startsAt',s.starts_at,'endsAt',s.ends_at,
  'status',b.status,'changedAt',b.changed_at)
 INTO details FROM shop.purchase_pickup_bookings b JOIN shop.purchase_pickup_slots s ON s.id=b.slot_id WHERE b.thread_id=t.id;
 IF can_book AND actor=t.buyer_id AND coalesce(details->>'status','') NOT IN ('pending','confirmed') THEN
  SELECT coalesce(jsonb_agg(d),'[]'::jsonb) INTO choices FROM (
   SELECT s.id,s.location,s.spot_address AS address,s.starts_at AS "startsAt",s.ends_at AS "endsAt"
   FROM shop.purchase_pickup_slots s WHERE s.store_id=t.store_id AND s.enabled AND s.starts_at>statement_timestamp()
    AND NOT EXISTS(SELECT 1 FROM shop.purchase_pickup_bookings b WHERE b.slot_id=s.id AND b.status='confirmed')
   ORDER BY s.starts_at,s.id LIMIT 60
  ) d;
 END IF;
 RETURN jsonb_build_object('slots',choices,'booking',details,'canRequest',can_book AND actor=t.buyer_id,
  'canDecide',can_book AND actor=t.seller_id);
END $$;
REVOKE ALL ON FUNCTION shop.purchase_pickup(text,uuid,uuid,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.purchase_pickup(text,uuid,uuid,jsonb) TO eshop_public_app;
COMMIT;
