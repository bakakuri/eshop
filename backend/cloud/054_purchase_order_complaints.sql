BEGIN;
CREATE TABLE shop.purchase_order_complaints(
 id uuid PRIMARY KEY UNIQUE, thread_id uuid UNIQUE NOT NULL REFERENCES shop.purchase_chat_threads(id) ON DELETE CASCADE,
 reason text NOT NULL CHECK(length(reason) BETWEEN 1 AND 1200),
 photo bytea CHECK(octet_length(photo) BETWEEN 33 AND 153600),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), reviewed_at timestamptz,
 resolution text CHECK(length(resolution) BETWEEN 1 AND 700)
);
ALTER TABLE shop.purchase_order_complaints ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.purchase_order_complaints FROM PUBLIC,eshop_public_app;
GRANT SELECT(id,thread_id,reason,created_at,reviewed_at,resolution) ON shop.purchase_order_complaints TO eshop_public_app;
CREATE POLICY purchase_order_complaint_private ON shop.purchase_order_complaints FOR SELECT TO eshop_public_app
 USING(EXISTS(SELECT 1 FROM shop.purchase_chat_threads t WHERE t.id=thread_id AND
  (t.buyer_id=shop.purchase_chat_actor() OR (t.founder_id=shop.purchase_chat_actor() AND shop.purchase_chat_founder_active(t.founder_id)))));
CREATE FUNCTION shop.purchase_chat_get_complaint(p_thread uuid) RETURNS jsonb
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('id',c.id,'reason',c.reason,'hasPhoto',c.photo IS NOT NULL,'createdAt',c.created_at,
  'reviewedAt',c.reviewed_at,'resolution',c.resolution)
 FROM shop.purchase_order_complaints c JOIN shop.purchase_chat_threads t ON t.id=c.thread_id
 WHERE t.id=p_thread AND shop.purchase_chat_visible(t.buyer_id,t.seller_id,t.founder_id,t.store_id) AND
  (t.buyer_id=shop.purchase_chat_actor() OR (t.founder_id=shop.purchase_chat_actor() AND shop.purchase_chat_founder_active(t.founder_id)))
$$;
CREATE FUNCTION shop.purchase_chat_complaint_photo(p_thread uuid,p_id uuid) RETURNS bytea
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT c.photo FROM shop.purchase_order_complaints c JOIN shop.purchase_chat_threads t ON t.id=c.thread_id
 WHERE t.id=p_thread AND c.id=p_id AND shop.purchase_chat_visible(t.buyer_id,t.seller_id,t.founder_id,t.store_id) AND
  (t.buyer_id=shop.purchase_chat_actor() OR (t.founder_id=shop.purchase_chat_actor() AND shop.purchase_chat_founder_active(t.founder_id)))
$$;
CREATE FUNCTION shop.purchase_chat_change_complaint(p_thread uuid,p_id uuid,p_reason text,p_photo bytea,p_resolution text) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t shop.purchase_chat_threads%ROWTYPE; a uuid:=shop.purchase_chat_actor(); existing shop.purchase_order_complaints%ROWTYPE;
BEGIN
 SELECT * INTO t FROM shop.purchase_chat_threads x WHERE id=p_thread
 AND shop.purchase_chat_visible(x.buyer_id,x.seller_id,x.founder_id,x.store_id) FOR UPDATE;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 SELECT * INTO existing FROM shop.purchase_order_complaints WHERE thread_id=t.id;
 IF p_resolution IS NOT NULL THEN
  IF a IS DISTINCT FROM t.founder_id OR NOT shop.purchase_chat_founder_active(t.founder_id) THEN RETURN 'forbidden'; END IF;
  IF existing.id IS DISTINCT FROM p_id OR existing.id IS NULL THEN RETURN 'not_found'; END IF;
  IF length(btrim(p_resolution)) NOT BETWEEN 1 AND 700 OR replace(p_resolution,chr(10),'') ~ '[[:cntrl:]]' THEN RETURN 'invalid'; END IF;
  IF existing.reviewed_at IS NOT NULL THEN
   IF existing.resolution=btrim(p_resolution) THEN RETURN 'ok'; END IF;
   RETURN 'invalid_step';
  END IF;
  UPDATE shop.purchase_order_complaints SET reviewed_at=clock_timestamp(),resolution=btrim(p_resolution) WHERE id=p_id;
  RETURN 'ok';
 END IF;
 IF a IS DISTINCT FROM t.buyer_id THEN RETURN 'forbidden'; END IF;
 IF t.milestone NOT IN ('paid','preparing','shipped','delivered') THEN RETURN 'invalid_step'; END IF;
 IF existing.id IS NOT NULL THEN
  IF existing.id=p_id AND existing.reason=btrim(p_reason) AND existing.photo IS NOT DISTINCT FROM p_photo THEN RETURN 'ok'; END IF;
  RETURN 'invalid_step';
 END IF;
 IF p_id IS NULL OR length(coalesce(btrim(p_reason),'')) NOT BETWEEN 1 AND 1200 OR replace(p_reason,chr(10),'') ~ '[[:cntrl:]]'
  OR (p_photo IS NOT NULL AND (octet_length(p_photo) NOT BETWEEN 33 AND 153600 OR substring(p_photo FOR 8)<>decode('89504e470d0a1a0a','hex')))
 THEN RETURN 'invalid'; END IF;
 INSERT INTO shop.purchase_order_complaints(id,thread_id,reason,photo) VALUES(p_id,t.id,btrim(p_reason),p_photo) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RETURN 'invalid'; END IF;
 RETURN 'ok';
END $$;
REVOKE ALL ON FUNCTION shop.purchase_chat_get_complaint(uuid),shop.purchase_chat_complaint_photo(uuid,uuid),shop.purchase_chat_change_complaint(uuid,uuid,text,bytea,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.purchase_chat_get_complaint(uuid),shop.purchase_chat_complaint_photo(uuid,uuid),shop.purchase_chat_change_complaint(uuid,uuid,text,bytea,text) TO eshop_public_app;
COMMIT;
