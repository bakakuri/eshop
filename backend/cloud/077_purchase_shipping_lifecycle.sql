BEGIN;
ALTER TABLE shop.purchase_chat_proposals
 ADD COLUMN reply_due_at timestamptz,
 ADD COLUMN offer_expires_at timestamptz;
CREATE FUNCTION shop.shipping_terms_window() RETURNS trigger
 LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF TG_OP='INSERT' OR OLD.revision IS DISTINCT FROM NEW.revision THEN
  NEW.reply_due_at:=nullif(current_setting('eshop.shipping_reply_due',true),'')::timestamptz;
  NEW.offer_expires_at:=nullif(current_setting('eshop.shipping_offer_expiry',true),'')::timestamptz;
  IF (NEW.reply_due_at IS NOT NULL AND NEW.reply_due_at NOT BETWEEN clock_timestamp() AND clock_timestamp()+interval '30 days')
    OR (NEW.offer_expires_at IS NOT NULL AND NEW.offer_expires_at NOT BETWEEN clock_timestamp() AND clock_timestamp()+interval '30 days')
    OR (NEW.reply_due_at IS NOT NULL AND NEW.offer_expires_at IS NOT NULL AND NEW.reply_due_at>NEW.offer_expires_at) THEN
   RAISE EXCEPTION 'purchase_window_invalid' USING ERRCODE='23514';
  END IF;
 ELSIF OLD.buyer_confirmed_at IS NULL AND NEW.buyer_confirmed_at IS NOT NULL
       AND OLD.offer_expires_at IS NOT NULL AND OLD.offer_expires_at<=clock_timestamp() THEN
  RAISE EXCEPTION 'purchase_offer_expired' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER shipping_terms_window BEFORE INSERT OR UPDATE ON shop.purchase_chat_proposals
 FOR EACH ROW EXECUTE FUNCTION shop.shipping_terms_window();

CREATE TABLE shop.purchase_shipping_address_changes(
 thread_id uuid PRIMARY KEY REFERENCES shop.purchase_chat_threads ON DELETE CASCADE,
 id uuid NOT NULL UNIQUE,
 proposed_address text NOT NULL CHECK(length(btrim(proposed_address)) BETWEEN 1 AND 300),
 state text NOT NULL CHECK(state IN ('pending','accepted','rejected')),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE shop.purchase_shipping_addresses(
 thread_id uuid PRIMARY KEY REFERENCES shop.purchase_chat_threads ON DELETE CASCADE,
 address text NOT NULL CHECK(length(btrim(address)) BETWEEN 1 AND 300)
);
CREATE TABLE shop.purchase_shipping_parcels(
 thread_id uuid NOT NULL REFERENCES shop.purchase_chat_threads ON DELETE CASCADE,
 id uuid NOT NULL,
 label text NOT NULL CHECK(length(btrim(label)) BETWEEN 1 AND 120),
 carrier text NOT NULL CHECK(length(btrim(carrier)) BETWEEN 1 AND 80),
 tracking text NOT NULL CHECK(length(btrim(tracking)) BETWEEN 1 AND 100),
 state text NOT NULL CHECK(state IN ('planned','dispatched','in_transit','delivered')),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(thread_id,id), UNIQUE(thread_id,carrier,tracking)
);
CREATE TABLE shop.purchase_shipping_reminders(
 thread_id uuid NOT NULL REFERENCES shop.purchase_chat_threads ON DELETE CASCADE,
 revision uuid NOT NULL,
 sent_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(thread_id,revision)
);
CREATE TABLE shop.purchase_shipping_handover(
 thread_id uuid PRIMARY KEY REFERENCES shop.purchase_chat_threads ON DELETE CASCADE,
 slot_id uuid NOT NULL REFERENCES shop.purchase_pickup_slots,
 salt uuid NOT NULL,
 code_hash bytea NOT NULL,
 expires_at timestamptz NOT NULL,
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
 handed_over_at timestamptz
);
ALTER TABLE shop.purchase_shipping_address_changes ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.purchase_shipping_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.purchase_shipping_parcels ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.purchase_shipping_reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.purchase_shipping_handover ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.purchase_shipping_address_changes,shop.purchase_shipping_addresses,shop.purchase_shipping_parcels,
 shop.purchase_shipping_reminders,shop.purchase_shipping_handover FROM PUBLIC,eshop_public_app;
CREATE FUNCTION shop.purchase_shipping_lifecycle(p_thread uuid, p_action text, p_args jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 a uuid:=shop.purchase_chat_actor();
 t shop.purchase_chat_threads%ROWTYPE;
 booking shop.purchase_pickup_bookings%ROWTYPE;
 pickup_slot shop.purchase_pickup_slots%ROWTYPE;
 handover shop.purchase_shipping_handover%ROWTYPE;
 r shop.purchase_shipping_address_changes%ROWTYPE;
 parcel shop.purchase_shipping_parcels%ROWTYPE;
 proposal shop.purchase_chat_proposals%ROWTYPE;
 is_buyer boolean;
 is_seller boolean;
 order_open boolean;
 address_open boolean;
 pickup_open boolean;
 parcel_open boolean;
 reminder_open boolean;
 seller_reminder_open boolean;
 seller_due timestamptz;
 changed text;
 addr text;
 salt_v uuid;
 code_v text;
 expire_v timestamptz;
 parcels jsonb;
BEGIN
 IF a IS NULL OR NOT EXISTS(SELECT 1 FROM shop.local_users WHERE id=a AND NOT blocked) THEN
  RETURN jsonb_build_object('error','unauthorized'); END IF;
 IF p_action='view' THEN
  SELECT * INTO t FROM shop.purchase_chat_threads WHERE id=p_thread;
 ELSE
  SELECT * INTO t FROM shop.purchase_chat_threads WHERE id=p_thread FOR UPDATE;
 END IF;
 IF t.id IS NULL OR (a<>t.buyer_id AND a<>t.seller_id)
   OR NOT shop.purchase_chat_visible(t.buyer_id,t.seller_id,t.founder_id,t.store_id) THEN
  RETURN jsonb_build_object('error','purchase_shipping_not_found');
 END IF;
 is_buyer:=a=t.buyer_id;
 is_seller:=NOT is_buyer AND a=t.seller_id AND shop.purchase_chat_store_active(t.store_id,t.seller_id);
 order_open:=shop.purchase_chat_can_reply(t.buyer_id,t.seller_id,t.founder_id,t.store_id)
  AND NOT EXISTS(SELECT 1 FROM shop.purchase_chat_closures WHERE thread_id=t.id)
  AND NOT EXISTS(SELECT 1 FROM shop.purchase_chat_commerce WHERE thread_id=t.id AND cancellation->>'status' IN ('approved','pending'));
 SELECT * INTO proposal FROM shop.purchase_chat_proposals WHERE thread_id=t.id;
 SELECT * INTO booking FROM shop.purchase_pickup_bookings WHERE thread_id=t.id AND status='confirmed';
 SELECT * INTO pickup_slot FROM shop.purchase_pickup_slots WHERE id=booking.slot_id AND store_id=t.store_id AND enabled;
 SELECT * INTO handover FROM shop.purchase_shipping_handover WHERE thread_id=t.id AND slot_id=booking.slot_id;
 address_open:=order_open AND t.milestone IN ('awaiting_payment','paid','preparing')
   AND booking.slot_id IS NULL AND coalesce(proposal.terms->>'method','')<>'pickup'
   AND NOT EXISTS(SELECT 1 FROM shop.purchase_shipping_parcels WHERE thread_id=t.id AND state<>'planned');
 parcel_open:=order_open AND t.milestone IN ('paid','preparing','shipped') AND booking.slot_id IS NULL
   AND coalesce(proposal.terms->>'method','')<>'pickup';
 pickup_open:=order_open AND t.milestone NOT IN ('shipped','delivered')
   AND coalesce(pickup_slot.starts_at-interval '15 minutes'<=clock_timestamp() AND pickup_slot.ends_at>clock_timestamp(),false)
   AND handover.handed_over_at IS NULL;
 reminder_open:=order_open AND t.milestone='requested' AND proposal.buyer_confirmed_at IS NULL
   AND proposal.reply_due_at<=clock_timestamp() AND NOT EXISTS(SELECT 1 FROM shop.purchase_shipping_reminders
       WHERE thread_id=t.id AND revision=proposal.revision);
 seller_due:=t.created_at+interval '24 hours';
 seller_reminder_open:=order_open AND t.milestone='requested' AND proposal.revision IS NULL AND seller_due<=clock_timestamp()
   AND NOT EXISTS(SELECT 1 FROM shop.purchase_shipping_reminders WHERE thread_id=t.id AND revision=t.id);
 IF p_action='remind_seller' AND is_buyer AND seller_reminder_open THEN
   INSERT INTO shop.purchase_shipping_reminders(thread_id,revision) VALUES(t.id,t.id);
   INSERT INTO shop.purchase_chat_messages(thread_id,sender_id,body) VALUES(t.id,a,'შეხსენება: მყიდველი ჯერ კიდევ ელოდება შეკვეთის პირობებს.');
 ELSIF p_action='remind' AND is_seller AND reminder_open THEN
   INSERT INTO shop.purchase_shipping_reminders(thread_id,revision) VALUES(t.id,proposal.revision);
   INSERT INTO shop.purchase_chat_messages(thread_id,sender_id,body) VALUES(t.id,a,'შეხსენება: გამყიდველი ელოდება შეთავაზებაზე შენს პასუხს.');
 ELSIF p_action='request_address' AND is_buyer AND address_open THEN
   addr:=btrim(p_args->>'address');
   IF addr IS NULL OR length(addr) NOT BETWEEN 1 AND 300 OR addr~'[[:cntrl:]]' THEN
    RETURN jsonb_build_object('error','purchase_shipping_invalid'); END IF;
   INSERT INTO shop.purchase_shipping_address_changes(thread_id,id,proposed_address,state)
    VALUES(t.id,gen_random_uuid(),addr,'pending')
    ON CONFLICT(thread_id) DO UPDATE SET id=excluded.id,proposed_address=excluded.proposed_address,state='pending',updated_at=clock_timestamp()
    WHERE shop.purchase_shipping_address_changes.state<>'pending';
   IF NOT FOUND THEN RETURN jsonb_build_object('error','purchase_shipping_stale'); END IF;
 ELSIF p_action IN ('accept_address','reject_address') AND is_seller AND address_open THEN
   UPDATE shop.purchase_shipping_address_changes SET state=CASE WHEN p_action='accept_address' THEN 'accepted' ELSE 'rejected' END,updated_at=clock_timestamp()
    WHERE thread_id=t.id AND id=(p_args->>'id')::uuid AND state='pending' RETURNING proposed_address INTO addr;
   IF NOT FOUND THEN RETURN jsonb_build_object('error','purchase_shipping_stale'); END IF;
   IF p_action='accept_address' THEN
    INSERT INTO shop.purchase_shipping_addresses(thread_id,address) VALUES(t.id,addr)
     ON CONFLICT(thread_id) DO UPDATE SET address=excluded.address;
   END IF;
 ELSIF p_action='add_parcel' AND is_seller AND parcel_open THEN
   IF (SELECT count(*) FROM shop.purchase_shipping_parcels WHERE thread_id=t.id)>=20
    THEN RETURN jsonb_build_object('error','purchase_parcel_limit'); END IF;
   INSERT INTO shop.purchase_shipping_parcels(thread_id,id,label,carrier,tracking,state)
    VALUES(t.id,gen_random_uuid(),btrim(p_args->>'label'),btrim(p_args->>'carrier'),btrim(p_args->>'tracking'),'planned')
    ON CONFLICT(thread_id,carrier,tracking) DO NOTHING;
   IF NOT FOUND THEN RETURN jsonb_build_object('error','purchase_shipping_stale'); END IF;
 ELSIF p_action='advance_parcel' AND is_seller AND parcel_open THEN
   changed:=p_args->>'state';
   UPDATE shop.purchase_shipping_parcels SET state=changed,updated_at=clock_timestamp()
    WHERE thread_id=t.id AND id=(p_args->>'id')::uuid AND
     ((state='planned' AND changed='dispatched') OR (state='dispatched' AND changed='in_transit') OR (state='in_transit' AND changed='delivered'));
   IF NOT FOUND THEN RETURN jsonb_build_object('error','purchase_shipping_stale'); END IF;
 ELSIF p_action='issue_code' AND is_buyer AND pickup_open THEN
   IF handover.expires_at>clock_timestamp() THEN RETURN jsonb_build_object('error','purchase_code_already_active'); END IF;
   salt_v:=gen_random_uuid();
   code_v:=upper(substr(replace(gen_random_uuid()::text,'-',''),1,10));
   expire_v:=least(clock_timestamp()+interval '10 minutes',pickup_slot.ends_at);
   INSERT INTO shop.purchase_shipping_handover(thread_id,slot_id,salt,code_hash,expires_at)
    VALUES(t.id,booking.slot_id,salt_v,sha256(convert_to(salt_v::text||code_v,'UTF8')),expire_v)
    ON CONFLICT(thread_id) DO UPDATE SET slot_id=excluded.slot_id,salt=excluded.salt,code_hash=excluded.code_hash,expires_at=excluded.expires_at,attempts=0;
   RETURN jsonb_build_object('code',code_v,'expiresAt',expire_v);
 ELSIF p_action='verify_code' AND is_seller AND pickup_open THEN
   IF handover.thread_id IS NULL OR handover.expires_at<=clock_timestamp() OR handover.attempts>=5 THEN
    RETURN jsonb_build_object('error','purchase_code_unavailable'); END IF;
   IF sha256(convert_to(handover.salt::text||coalesce(p_args->>'code',''),'UTF8'))<>handover.code_hash THEN
    UPDATE shop.purchase_shipping_handover SET attempts=attempts+1 WHERE thread_id=t.id;
    RETURN jsonb_build_object('error','purchase_code_invalid');
   END IF;
   UPDATE shop.purchase_shipping_handover SET handed_over_at=clock_timestamp() WHERE thread_id=t.id RETURNING * INTO handover;
 ELSIF p_action<>'view' THEN
   RETURN jsonb_build_object('error','purchase_shipping_forbidden');
 END IF;
 SELECT * INTO r FROM shop.purchase_shipping_address_changes WHERE thread_id=t.id;
 SELECT address INTO addr FROM shop.purchase_shipping_addresses WHERE thread_id=t.id;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'label',label,'carrier',carrier,'tracking',tracking,'state',state,'updatedAt',updated_at)
  ORDER BY updated_at,id),'[]'::jsonb) INTO parcels FROM shop.purchase_shipping_parcels WHERE thread_id=t.id;
 RETURN jsonb_build_object('canRequestAddress',address_open AND is_buyer AND coalesce(r.state,'')<>'pending',
  'canDecideAddress',address_open AND is_seller AND coalesce(r.state,'')='pending',
  'addressChange',CASE WHEN r.id IS NOT NULL THEN jsonb_build_object('id',r.id,'address',r.proposed_address,'state',r.state) END,
  'acceptedAddress',addr,'parcels',parcels,'canManageParcels',parcel_open AND is_seller,
  'canIssueCode',pickup_open AND is_buyer AND (handover.expires_at IS NULL OR handover.expires_at<=clock_timestamp()),
  'canVerifyCode',pickup_open AND is_seller AND handover.expires_at>clock_timestamp() AND handover.attempts<5,
  'handoverAt',handover.handed_over_at,'codeExpiresAt',handover.expires_at,'canRemind',coalesce(reminder_open AND is_seller,false),
  'remindedAt',(SELECT sent_at FROM shop.purchase_shipping_reminders WHERE thread_id=t.id AND revision=proposal.revision),
  'sellerDueAt',CASE WHEN t.milestone='requested' AND proposal.revision IS NULL THEN seller_due END,
  'canRemindSeller',seller_reminder_open AND is_buyer,
  'sellerRemindedAt',(SELECT sent_at FROM shop.purchase_shipping_reminders WHERE thread_id=t.id AND revision=t.id),
  'replyDueAt',proposal.reply_due_at,'offerExpiresAt',proposal.offer_expires_at,'confirmedAt',proposal.buyer_confirmed_at);
END $$;
REVOKE ALL ON FUNCTION shop.purchase_shipping_lifecycle(uuid,text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.purchase_shipping_lifecycle(uuid,text,jsonb) TO eshop_public_app;
COMMIT;
