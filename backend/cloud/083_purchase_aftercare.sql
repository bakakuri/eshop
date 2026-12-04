BEGIN;
CREATE TABLE shop.purchase_aftercare (
 thread_id uuid NOT NULL REFERENCES shop.purchase_chat_threads(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('delivery','return','warranty_terms','warranty_claim')),
 slot text NOT NULL, state text NOT NULL, note text NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(), retry_date date,
 PRIMARY KEY(thread_id,kind,slot)
);
ALTER TABLE shop.purchase_aftercare ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.purchase_aftercare FROM PUBLIC,eshop_public_app;
CREATE FUNCTION shop.purchase_aftercare_read(p_thread uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('stage',t.milestone,'buyer',t.buyer_id=shop.purchase_chat_actor(),
 'seller',t.seller_id=shop.purchase_chat_actor() AND t.buyer_id<>shop.purchase_chat_actor(),
 'staff',t.buyer_id<>shop.purchase_chat_actor() AND shop.purchase_chat_actor() IN (t.seller_id,t.founder_id),
 'proposal',p.revision,'agreed',p.buyer_confirmed_at IS NOT NULL,
 'parcels',coalesce((SELECT jsonb_agg(jsonb_build_object('id',pcl.id,'label',pcl.label,'state',pcl.state) ORDER BY pcl.updated_at)
 FROM shop.purchase_shipping_parcels pcl WHERE pcl.thread_id=t.id),'[]'::jsonb),
 'returns',coalesce(
 (SELECT jsonb_agg(r) FROM (SELECT 'full'::text AS slot,'მთლიანი შეკვეთა'::text AS label,c.return_request->>'status' AS decision
 WHERE c.return_request IS NOT NULL UNION ALL SELECT x.id::text,coalesce(t.snapshot->'items'->x.line_no->>'title','ნივთი')||' × '||x.quantity,x.status
 FROM shop.purchase_chat_line_returns x WHERE x.thread_id=t.id) r),'[]'::jsonb),
 'progress',coalesce((SELECT jsonb_agg(jsonb_build_object('kind',a.kind,'slot',a.slot,'state',a.state,
 'note',a.note,'date',a.retry_date,'updatedAt',a.updated_at) ORDER BY a.updated_at)
 FROM shop.purchase_aftercare a WHERE a.thread_id=t.id AND (a.kind<>'warranty_terms' OR a.slot=p.revision::text)),'[]'::jsonb))
 FROM shop.purchase_chat_threads t
 LEFT JOIN shop.purchase_chat_commerce c ON c.thread_id=t.id
 LEFT JOIN shop.purchase_chat_proposals p ON p.thread_id=t.id
 WHERE t.id=p_thread AND shop.purchase_chat_visible(t.buyer_id,t.seller_id,t.founder_id,t.store_id)
$$;
CREATE FUNCTION shop.purchase_aftercare_warranty(p_thread uuid,p_revision uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT a.note FROM shop.purchase_aftercare a JOIN shop.purchase_chat_threads t ON t.id=a.thread_id
 WHERE t.id=p_thread AND a.kind='warranty_terms' AND a.slot=p_revision::text
 AND shop.purchase_chat_visible(t.buyer_id,t.seller_id,t.founder_id,t.store_id)
$$;
REVOKE ALL ON FUNCTION shop.purchase_aftercare_warranty(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.purchase_aftercare_warranty(uuid,uuid) TO eshop_public_app;
CREATE FUNCTION shop.purchase_aftercare_change(p_thread uuid,p_kind text,p_slot text,p_step text,p_note text,p_date date) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t shop.purchase_chat_threads%ROWTYPE; p shop.purchase_chat_proposals%ROWTYPE;
 who uuid:=shop.purchase_chat_actor(); at_state text; approved boolean:=false; message text; new_revision uuid; k text:=p_slot;
BEGIN
 SELECT * INTO t FROM shop.purchase_chat_threads x WHERE id=p_thread
 AND shop.purchase_chat_visible(x.buyer_id,x.seller_id,x.founder_id,x.store_id) FOR UPDATE;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 IF length(coalesce(p_note,''))>500 OR replace(coalesce(p_note,''),chr(10),'')~'[[:cntrl:]]' THEN RETURN 'invalid'; END IF;
 IF p_kind='warranty_terms' THEN
  SELECT * INTO p FROM shop.purchase_chat_proposals WHERE thread_id=t.id;
  IF who IS DISTINCT FROM t.seller_id OR who=t.buyer_id THEN RETURN 'forbidden'; END IF;
  IF t.milestone<>'requested' OR p.revision::text IS DISTINCT FROM p_slot OR p.buyer_confirmed_at IS NOT NULL OR p.offer_expires_at<=clock_timestamp() OR p.reply_due_at<=clock_timestamp()
   OR EXISTS(SELECT 1 FROM shop.purchase_chat_closures WHERE thread_id=t.id) THEN RETURN 'invalid_step'; END IF;
  IF p_step IS DISTINCT FROM 'offered' OR coalesce(length(btrim(p_note)),0)<1 OR p_date IS NOT NULL THEN RETURN 'invalid'; END IF;
  DELETE FROM shop.purchase_aftercare WHERE thread_id=t.id AND kind='warranty_terms';
  new_revision:=gen_random_uuid(); k:=new_revision::text;
  PERFORM set_config('eshop.shipping_reply_due',coalesce(p.reply_due_at::text,''),true);
  PERFORM set_config('eshop.shipping_offer_expiry',coalesce(p.offer_expires_at::text,''),true);
  UPDATE shop.purchase_chat_proposals SET revision=new_revision,seller_confirmed_at=clock_timestamp() WHERE thread_id=t.id;
  message:='გამყიდველმა საგარანტიო პირობები განაახლა. მყიდველმა ახალი პირობები უნდა ნახოს და დაადასტუროს.';
 ELSIF p_kind='warranty_claim' THEN
  IF who IS DISTINCT FROM t.buyer_id THEN RETURN 'forbidden'; END IF;
  IF p_slot IS DISTINCT FROM 'order' OR p_step IS DISTINCT FROM 'submitted' OR coalesce(length(btrim(p_note)),0)<1 OR p_date IS NOT NULL
   OR t.milestone<>'delivered' OR NOT EXISTS(SELECT 1 FROM shop.purchase_chat_proposals pp JOIN shop.purchase_aftercare a ON a.thread_id=pp.thread_id AND a.kind='warranty_terms' AND a.slot=pp.revision::text WHERE pp.thread_id=t.id AND pp.buyer_confirmed_at IS NOT NULL)
   OR EXISTS(SELECT 1 FROM shop.purchase_aftercare WHERE thread_id=t.id AND kind=p_kind AND slot=k) THEN RETURN 'invalid_step'; END IF;
  message:='მყიდველმა საგარანტიო მოთხოვნა გამოგზავნა.';
 ELSE
  IF who=t.buyer_id OR who NOT IN (t.seller_id,t.founder_id) THEN RETURN 'forbidden'; END IF;
  SELECT a.state INTO at_state FROM shop.purchase_aftercare a WHERE a.thread_id=t.id AND a.kind=p_kind AND a.slot=k;
  IF p_kind='delivery' THEN
   IF t.milestone<>'shipped' OR (k='order' AND EXISTS(SELECT 1 FROM shop.purchase_shipping_parcels x WHERE x.thread_id=t.id))
    OR (k<>'order' AND NOT EXISTS(SELECT 1 FROM shop.purchase_shipping_parcels x WHERE x.thread_id=t.id AND x.id::text=k AND x.state IN ('dispatched','in_transit')))
    THEN RETURN 'invalid_step'; END IF;
   IF p_step='failed' AND coalesce(at_state,'') IN ('','retry_scheduled') AND p_date IS NULL AND length(btrim(coalesce(p_note,'')))>0 THEN
    message:='ჩაბარების მცდელობა ვერ შესრულდა.';
   ELSIF p_step='retry_scheduled' AND at_state='failed' AND p_date BETWEEN (clock_timestamp() AT TIME ZONE 'Asia/Tbilisi')::date AND (clock_timestamp() AT TIME ZONE 'Asia/Tbilisi')::date+90 AND length(btrim(coalesce(p_note,'')))>0 THEN
    message:='გამყიდველმა ჩაბარების განმეორებითი მცდელობა მიუთითა.';
   ELSE RETURN 'invalid_step'; END IF;
  ELSIF p_kind='return' THEN
   IF p_date IS NOT NULL OR t.milestone<>'delivered' THEN RETURN 'invalid_step'; END IF;
   IF k='full' THEN
    SELECT return_request->>'status'='approved' INTO approved FROM shop.purchase_chat_commerce WHERE thread_id=t.id;
   ELSE
    SELECT status='approved' INTO approved FROM shop.purchase_chat_line_returns WHERE thread_id=t.id AND id::text=k;
   END IF;
   IF approved IS DISTINCT FROM true THEN RETURN 'invalid_step'; END IF;
   IF p_step='sending' AND at_state IS NULL AND length(btrim(coalesce(p_note,'')))>0 THEN message:='დაბრუნების ინსტრუქცია გაიგზავნა.';
   ELSIF p_step='received' AND at_state='sending' THEN message:='დაბრუნებული ნივთი მიღებულია.';
   ELSIF p_step='completed' AND at_state='received' AND length(btrim(coalesce(p_note,'')))>0 THEN message:='ნივთის დაბრუნების საქმე დასრულდა. თანხა ავტომატურად არ დაბრუნებულა.';
   ELSE RETURN 'invalid_step'; END IF;
  ELSE RETURN 'invalid'; END IF;
 END IF;
 INSERT INTO shop.purchase_aftercare(thread_id,kind,slot,state,note,retry_date) VALUES(t.id,p_kind,k,p_step,btrim(coalesce(p_note,'')),p_date)
 ON CONFLICT(thread_id,kind,slot) DO UPDATE SET state=EXCLUDED.state,note=EXCLUDED.note,retry_date=EXCLUDED.retry_date,updated_at=clock_timestamp();
 PERFORM shop.purchase_chat_event(t,who,'aftercare_'||p_step,message||
  CASE WHEN p_kind IN ('delivery','return') AND coalesce(length(btrim(p_note)),0)>0 THEN ' '||btrim(p_note) ELSE '' END||
  CASE WHEN p_date IS NOT NULL THEN ' '||p_date::text ELSE '' END);
 RETURN 'ok';
END $$;
REVOKE ALL ON FUNCTION shop.purchase_aftercare_read(uuid),shop.purchase_aftercare_change(uuid,text,text,text,text,date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.purchase_aftercare_read(uuid),shop.purchase_aftercare_change(uuid,text,text,text,text,date) TO eshop_public_app;
COMMIT;
