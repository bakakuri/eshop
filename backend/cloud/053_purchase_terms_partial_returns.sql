BEGIN;
CREATE TABLE shop.purchase_chat_proposals (
 thread_id uuid PRIMARY KEY REFERENCES shop.purchase_chat_threads(id) ON DELETE CASCADE,
 revision uuid NOT NULL, quote jsonb NOT NULL, terms jsonb NOT NULL, items jsonb NOT NULL,
 seller_confirmed_at timestamptz NOT NULL, buyer_confirmed_at timestamptz
);
CREATE TABLE shop.purchase_chat_line_returns (
 id uuid PRIMARY KEY, thread_id uuid NOT NULL REFERENCES shop.purchase_chat_threads(id) ON DELETE CASCADE,
 line_no smallint NOT NULL CHECK(line_no BETWEEN 0 AND 9), quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 1000000),
 reason text NOT NULL CHECK(length(reason) BETWEEN 1 AND 500),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 requested_at timestamptz NOT NULL DEFAULT clock_timestamp(), resolved_at timestamptz
);
CREATE INDEX purchase_line_returns_by_chat ON shop.purchase_chat_line_returns(thread_id,line_no,status);
ALTER TABLE shop.purchase_chat_proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.purchase_chat_line_returns ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.purchase_chat_proposals,shop.purchase_chat_line_returns FROM PUBLIC,eshop_public_app;
GRANT SELECT ON shop.purchase_chat_proposals,shop.purchase_chat_line_returns TO eshop_public_app;
CREATE POLICY purchase_chat_proposal_participants ON shop.purchase_chat_proposals FOR SELECT TO eshop_public_app
 USING(EXISTS(SELECT 1 FROM shop.purchase_chat_threads t WHERE t.id=thread_id));
CREATE POLICY purchase_chat_line_returns_participants ON shop.purchase_chat_line_returns FOR SELECT TO eshop_public_app
 USING(EXISTS(SELECT 1 FROM shop.purchase_chat_threads t WHERE t.id=thread_id));

CREATE FUNCTION shop.purchase_chat_offer_terms(p_id uuid,p_revision uuid,p_quote jsonb,p_terms jsonb) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t shop.purchase_chat_threads%ROWTYPE; a uuid:=shop.purchase_chat_actor(); fee numeric; total_items numeric; currency text;
 city text; country text; method text; terms text; pay text; first_day date; last_day date; delivery jsonb; lines jsonb;
BEGIN
 SELECT * INTO t FROM shop.purchase_chat_threads x WHERE id=p_id
   AND shop.purchase_chat_visible(x.buyer_id,x.seller_id,x.founder_id,x.store_id) FOR UPDATE;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 IF a IS DISTINCT FROM t.seller_id OR a=t.buyer_id OR NOT shop.purchase_chat_store_active(t.store_id,t.seller_id) THEN RETURN 'forbidden'; END IF;
 IF t.milestone<>'requested' OR EXISTS(SELECT 1 FROM shop.purchase_chat_closures x WHERE x.thread_id=t.id) OR EXISTS(
   SELECT 1 FROM shop.purchase_chat_commerce c WHERE c.thread_id=t.id AND c.cancellation->>'status' IN ('approved','pending')) THEN RETURN 'invalid_step'; END IF;
 IF p_revision IS NULL OR jsonb_typeof(p_quote->'shippingFee') IS DISTINCT FROM 'number' OR jsonb_typeof(p_terms) IS DISTINCT FROM 'object'
   OR p_terms-'country'-'city'-'method'-'conditions'-'etaEarliest'-'etaLatest'-'paymentTerms'<>'{}'::jsonb
   OR EXISTS(SELECT 1 FROM jsonb_each(p_terms) WHERE jsonb_typeof(value)<>'string') THEN RETURN 'invalid'; END IF;
 fee:=(p_quote->>'shippingFee')::numeric;
 city:=btrim(coalesce(p_terms->>'city',''));country:=btrim(coalesce(p_terms->>'country',''));
 method:=btrim(coalesce(p_terms->>'method','')); terms:=btrim(coalesce(p_terms->>'conditions',''));
 pay:=btrim(coalesce(p_terms->>'paymentTerms',''));
 IF fee<0 OR fee>1000000 OR fee<>round(fee,2) OR length(city) NOT BETWEEN 1 AND 100 OR city~'[[:cntrl:]]'
  OR country !~ '^[A-Z]{2}$' OR method NOT IN ('courier','post','express','pickup') OR length(terms)>500 OR terms~'[[:cntrl:]]'
  OR length(pay) NOT BETWEEN 1 AND 500 OR pay~'[[:cntrl:]]'
  OR coalesce(p_terms->>'etaEarliest','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  OR coalesce(p_terms->>'etaLatest','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RETURN 'invalid'; END IF;
 BEGIN first_day:=(p_terms->>'etaEarliest')::date; last_day:=(p_terms->>'etaLatest')::date;
  EXCEPTION WHEN datetime_field_overflow OR invalid_datetime_format THEN RETURN 'invalid'; END;
 IF first_day<current_date OR last_day<first_day OR last_day>current_date+365 THEN RETURN 'invalid'; END IF;
 currency:=t.snapshot->>'currency'; total_items:=round((t.snapshot->>'price')::numeric*t.quantity,2);
 IF NOT coalesce(currency IN ('GBP','EUR','GEL','USD'),false) OR total_items IS NULL OR total_items<0 OR total_items>1000000000000 THEN RETURN 'invalid'; END IF;
 delivery:=jsonb_build_object('country',country,'city',city,'method',method,'conditions',terms,'etaEarliest',first_day,'etaLatest',last_day,'paymentTerms',pay);
 SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object('itemId',v->>'itemId','title',v->>'title','sku',v->>'sku','quantity',v->'quantity',
  'price',v->'price','currency',v->>'currency','selected',v->'selected')) ORDER BY n) INTO lines
 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(t.snapshot->'items')='array' THEN t.snapshot->'items' ELSE jsonb_build_array(t.snapshot||jsonb_build_object('quantity',t.quantity)) END)
 WITH ORDINALITY AS x(v,n);
 INSERT INTO shop.purchase_chat_proposals(thread_id,revision,quote,terms,items,seller_confirmed_at)
 VALUES(t.id,p_revision,jsonb_build_object('currency',currency,'subtotal',total_items,'shippingFee',fee,'total',total_items+fee),delivery,lines,clock_timestamp())
 ON CONFLICT(thread_id) DO UPDATE SET revision=EXCLUDED.revision,quote=EXCLUDED.quote,terms=EXCLUDED.terms,items=EXCLUDED.items,
 seller_confirmed_at=EXCLUDED.seller_confirmed_at,buyer_confirmed_at=NULL;
 PERFORM shop.purchase_chat_event(t,a,'terms_offered','გამყიდველმა დაადასტურა პირობები და გაუგზავნა მყიდველს.');
 RETURN 'ok';
END $$;

CREATE FUNCTION shop.purchase_chat_confirm_terms(p_id uuid,p_revision uuid) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t shop.purchase_chat_threads%ROWTYPE; p shop.purchase_chat_proposals%ROWTYPE;
 a uuid:=shop.purchase_chat_actor(); result text;
BEGIN
 SELECT * INTO t FROM shop.purchase_chat_threads x WHERE id=p_id
  AND shop.purchase_chat_visible(x.buyer_id,x.seller_id,x.founder_id,x.store_id) FOR UPDATE;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 IF a IS DISTINCT FROM t.buyer_id THEN RETURN 'forbidden'; END IF;
 SELECT * INTO p FROM shop.purchase_chat_proposals WHERE thread_id=t.id;
 IF NOT FOUND OR p.revision IS DISTINCT FROM p_revision THEN RETURN 'stale'; END IF;
 IF p.buyer_confirmed_at IS NOT NULL THEN RETURN 'ok'; END IF;
 IF t.milestone<>'requested' OR NOT shop.purchase_chat_store_active(t.store_id,t.seller_id) OR EXISTS(
   SELECT 1 FROM shop.purchase_chat_closures x WHERE x.thread_id=t.id) THEN RETURN 'invalid_step'; END IF;
 BEGIN
  UPDATE shop.purchase_chat_proposals SET buyer_confirmed_at=clock_timestamp() WHERE thread_id=t.id;
  PERFORM set_config('eshop.purchase_chat_actor',t.seller_id::text,true);
  result:=shop.accept_purchase_chat_delivery_agreement(t.id,jsonb_build_object('shippingFee',p.quote->'shippingFee'),p.terms-'paymentTerms');
  PERFORM set_config('eshop.purchase_chat_actor',a::text,true);
  IF result<>'ok' THEN RAISE EXCEPTION 'No reservation' USING ERRCODE='PT605'; END IF;
 EXCEPTION WHEN SQLSTATE 'PT605' THEN RETURN result;
 END;
 PERFORM shop.purchase_chat_event(t,a,'terms_confirmed','მყიდველმა დაადასტურა იგივე პირობები. გადახდა საიტის გარეთ ხდება.');
 RETURN 'ok';
END $$;

CREATE FUNCTION shop.purchase_chat_check_order_guards() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_TABLE_NAME='purchase_chat_threads' THEN
  IF OLD.milestone='requested' AND NEW.milestone='awaiting_payment' AND (EXISTS(
    SELECT 1 FROM shop.purchase_chat_proposals x WHERE x.thread_id=NEW.id AND x.buyer_confirmed_at IS NULL
  ) OR (NEW.snapshot->>'termsVersion'='2' AND NOT EXISTS(SELECT 1 FROM shop.purchase_chat_proposals x WHERE x.thread_id=NEW.id AND x.buyer_confirmed_at IS NOT NULL))) THEN RAISE EXCEPTION 'purchase_agreement_pending' USING ERRCODE='23514'; END IF;
 ELSE
  IF NEW.return_request IS NOT NULL AND EXISTS(SELECT 1 FROM shop.purchase_chat_line_returns x
      WHERE x.thread_id=NEW.thread_id AND x.status IN ('pending','approved'))
  THEN RAISE EXCEPTION 'purchase_partial_return_active' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER purchase_chat_order_terms_guard BEFORE UPDATE OF milestone ON shop.purchase_chat_threads
 FOR EACH ROW EXECUTE FUNCTION shop.purchase_chat_check_order_guards();
CREATE TRIGGER purchase_chat_whole_return_guard BEFORE INSERT OR UPDATE OF return_request ON shop.purchase_chat_commerce
 FOR EACH ROW EXECUTE FUNCTION shop.purchase_chat_check_order_guards();

CREATE FUNCTION shop.purchase_chat_manage_line_return(p_thread uuid,p_id uuid,p_line int,p_quantity int,p_reason text,p_decision text) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t shop.purchase_chat_threads%ROWTYPE; a uuid:=shop.purchase_chat_actor();
 q int; existing shop.purchase_chat_line_returns%ROWTYPE;
BEGIN
 SELECT * INTO t FROM shop.purchase_chat_threads x WHERE id=p_thread
  AND shop.purchase_chat_visible(x.buyer_id,x.seller_id,x.founder_id,x.store_id) FOR UPDATE;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 IF p_id IS NULL OR t.milestone<>'delivered' OR jsonb_typeof(t.snapshot->'items') IS DISTINCT FROM 'array'
  OR EXISTS(SELECT 1 FROM shop.purchase_chat_commerce c WHERE c.thread_id=t.id AND
    (c.return_request->>'status' IN ('pending','approved') OR c.cancellation->>'status'='approved'))
 THEN RETURN 'invalid_step'; END IF;
 SELECT * INTO existing FROM shop.purchase_chat_line_returns WHERE id=p_id AND thread_id=t.id;
 IF p_decision IS NOT NULL THEN
  IF a=t.buyer_id OR NOT((a=t.seller_id AND shop.purchase_chat_store_active(t.store_id,t.seller_id)) OR
    (a=t.founder_id AND shop.purchase_chat_founder_active(t.founder_id))) THEN RETURN 'forbidden'; END IF;
  IF existing.id IS NULL THEN RETURN 'not_found'; END IF;
  IF p_decision NOT IN ('approved','rejected') OR existing.status NOT IN ('pending',p_decision) THEN RETURN 'invalid_step'; END IF;
  IF existing.status=p_decision THEN RETURN 'ok'; END IF;
  UPDATE shop.purchase_chat_line_returns SET status=p_decision,resolved_at=clock_timestamp() WHERE id=existing.id;
  PERFORM shop.purchase_chat_event(t,a,'line_return_reviewed','ნაწილობრივი დაბრუნების მოთხოვნა განხილულია. თანხა ავტომატურად არ დაბრუნებულა.');
  RETURN 'ok';
 END IF;
 IF a IS DISTINCT FROM t.buyer_id THEN RETURN 'forbidden'; END IF;
 IF p_line IS NULL OR p_line NOT BETWEEN 0 AND 9 OR p_quantity IS NULL OR p_quantity NOT BETWEEN 1 AND 1000000
    OR length(coalesce(btrim(p_reason),'')) NOT BETWEEN 1 AND 500 OR replace(p_reason,chr(10),'')~'[[:cntrl:]]' THEN RETURN 'invalid'; END IF;
 IF existing.id IS NOT NULL THEN
  IF existing.line_no=p_line AND existing.quantity=p_quantity AND existing.reason=btrim(p_reason) THEN RETURN 'ok'; END IF;
  RETURN 'invalid';
 END IF;
 q:=(t.snapshot->'items'->p_line->>'quantity')::int;
 IF q IS NULL OR p_quantity+(SELECT coalesce(sum(quantity),0) FROM shop.purchase_chat_line_returns
  WHERE thread_id=t.id AND line_no=p_line AND status IN ('pending','approved'))>q THEN RETURN 'quantity'; END IF;
 IF (SELECT count(*) FROM shop.purchase_chat_line_returns WHERE thread_id=t.id)>=50 THEN RETURN 'invalid_step'; END IF;
 INSERT INTO shop.purchase_chat_line_returns(id,thread_id,line_no,quantity,reason) VALUES(p_id,t.id,p_line,p_quantity,btrim(p_reason))
 ON CONFLICT(id) DO NOTHING;
 IF NOT FOUND THEN RETURN 'invalid'; END IF;
 PERFORM shop.purchase_chat_event(t,a,'line_return_requested','მყიდველმა მოითხოვა შეკვეთის ნაწილის დაბრუნება.');
 RETURN 'ok';
END $$;
REVOKE ALL ON FUNCTION shop.purchase_chat_check_order_guards() FROM PUBLIC,eshop_public_app;
REVOKE ALL ON FUNCTION shop.purchase_chat_offer_terms(uuid,uuid,jsonb,jsonb),shop.purchase_chat_confirm_terms(uuid,uuid),shop.purchase_chat_manage_line_return(uuid,uuid,int,int,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.purchase_chat_offer_terms(uuid,uuid,jsonb,jsonb),shop.purchase_chat_confirm_terms(uuid,uuid),shop.purchase_chat_manage_line_return(uuid,uuid,int,int,text,text) TO eshop_public_app;
COMMIT;
