BEGIN;
CREATE OR REPLACE FUNCTION shop.purchase_chat_offer_terms(p_id uuid,p_revision uuid,p_quote jsonb,p_terms jsonb) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t shop.purchase_chat_threads%ROWTYPE; a uuid:=shop.purchase_chat_actor(); fee numeric; total_items numeric; currency text;
 city text; country text; method text; terms text; pay text; first_day date; last_day date; dispatch_day date; delivery jsonb; lines jsonb;
BEGIN
 SELECT * INTO t FROM shop.purchase_chat_threads x WHERE id=p_id
   AND shop.purchase_chat_visible(x.buyer_id,x.seller_id,x.founder_id,x.store_id) FOR UPDATE;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 IF a IS DISTINCT FROM t.seller_id OR a=t.buyer_id OR NOT shop.purchase_chat_store_active(t.store_id,t.seller_id) THEN RETURN 'forbidden'; END IF;
 IF t.milestone<>'requested' OR EXISTS(SELECT 1 FROM shop.purchase_chat_closures x WHERE x.thread_id=t.id) OR EXISTS(
   SELECT 1 FROM shop.purchase_chat_commerce c WHERE c.thread_id=t.id AND c.cancellation->>'status' IN ('approved','pending')) THEN RETURN 'invalid_step'; END IF;
 IF p_revision IS NULL OR jsonb_typeof(p_quote->'shippingFee') IS DISTINCT FROM 'number' OR jsonb_typeof(p_terms) IS DISTINCT FROM 'object'
   OR p_terms-'country'-'city'-'method'-'conditions'-'etaEarliest'-'etaLatest'-'paymentTerms'-'dispatchBy'<>'{}'::jsonb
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
 IF p_terms ? 'dispatchBy' THEN
  IF method='pickup' OR coalesce(p_terms->>'dispatchBy','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RETURN 'invalid'; END IF;
  BEGIN dispatch_day:=(p_terms->>'dispatchBy')::date;
  EXCEPTION WHEN datetime_field_overflow OR invalid_datetime_format THEN RETURN 'invalid'; END;
  IF dispatch_day<(statement_timestamp() AT TIME ZONE 'Asia/Tbilisi')::date OR dispatch_day>first_day THEN RETURN 'invalid'; END IF;
 END IF;
 currency:=t.snapshot->>'currency'; total_items:=round((t.snapshot->>'price')::numeric*t.quantity,2);
 IF NOT coalesce(currency IN ('GBP','EUR','GEL','USD'),false) OR total_items IS NULL OR total_items<0 OR total_items>1000000000000 THEN RETURN 'invalid'; END IF;
 delivery:=jsonb_build_object('country',country,'city',city,'method',method,'conditions',terms,'etaEarliest',first_day,'etaLatest',last_day,'paymentTerms',pay);
 IF dispatch_day IS NOT NULL THEN delivery:=delivery||jsonb_build_object('dispatchBy',dispatch_day); END IF;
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

CREATE OR REPLACE FUNCTION shop.purchase_chat_confirm_terms(p_id uuid,p_revision uuid) RETURNS text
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
  result:=shop.accept_purchase_chat_delivery_agreement(t.id,jsonb_build_object('shippingFee',p.quote->'shippingFee'),p.terms-'paymentTerms'-'dispatchBy');
  PERFORM set_config('eshop.purchase_chat_actor',a::text,true);
  IF result<>'ok' THEN RAISE EXCEPTION 'No reservation' USING ERRCODE='PT605'; END IF;
 EXCEPTION WHEN SQLSTATE 'PT605' THEN RETURN result;
 END;
 PERFORM shop.purchase_chat_event(t,a,'terms_confirmed','მყიდველმა დაადასტურა იგივე პირობები. გადახდა საიტის გარეთ ხდება.');
 RETURN 'ok';
END $$;

CREATE FUNCTION shop.storefront_store_metrics(p_store uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
WITH target AS MATERIALIZED (
 SELECT s.id,s.owner_id FROM shop.seller_stores s WHERE s.id=p_store AND shop.community_public_store(s.id)
), recent AS MATERIALIZED (
 SELECT t.id,t.buyer_id,t.seller_id
 FROM target s JOIN shop.purchase_chat_threads t ON t.store_id=s.id AND t.seller_id=s.owner_id
 JOIN shop.catalog_products p ON p.id=t.product_id JOIN shop.product_details d ON d.product_id=p.id AND d.seller_id=s.id AND NOT d.is_demo
 WHERE t.created_at>=statement_timestamp()-interval '90 days' AND t.buyer_id NOT IN(t.seller_id,t.founder_id)
 AND p.payload->'demo' IS DISTINCT FROM 'true'::jsonb AND NOT(p.payload ? 'testBatch')
 AND left(lower(btrim(coalesce(p.payload->>'title',p.payload->>'name',''))),9)<>'[სატესტო]'
 AND left(lower(btrim(coalesce(t.snapshot->>'title',''))),9)<>'[სატესტო]'
 ORDER BY t.created_at DESC,t.id LIMIT 500
), replies AS (
 SELECT r.buyer_id,extract(epoch FROM(reply.created_at-asked.created_at)) seconds
 FROM recent r
 JOIN LATERAL(SELECT m.id,m.created_at FROM shop.purchase_chat_messages m
  WHERE m.thread_id=r.id AND m.sender_id=r.buyer_id AND m.milestone IS NULL AND m.commerce_event IS NULL
  ORDER BY m.id LIMIT 1) asked ON true
 JOIN LATERAL(SELECT m.created_at FROM shop.purchase_chat_messages m
  WHERE m.thread_id=r.id AND m.sender_id=r.seller_id AND m.milestone IS NULL AND m.commerce_event IS NULL
  AND m.id>asked.id AND m.created_at>=asked.created_at ORDER BY m.id LIMIT 1) reply ON true
), dispatches AS (
 SELECT r.buyer_id,(s.created_at AT TIME ZONE 'Asia/Tbilisi')::date<=(x.terms->>'dispatchBy')::date on_time
 FROM recent r JOIN shop.purchase_chat_proposals x ON x.thread_id=r.id
 JOIN shop.purchase_chat_commerce c ON c.thread_id=r.id AND c.hold_state='committed'
 JOIN shop.purchase_chat_messages s ON s.thread_id=r.id AND s.sender_id=r.seller_id AND s.milestone='shipped'
 WHERE x.buyer_confirmed_at IS NOT NULL AND x.seller_confirmed_at IS NOT NULL AND s.created_at>=x.buyer_confirmed_at
 AND x.terms->>'dispatchBy'~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' AND x.terms->>'method'<>'pickup'
 AND (c.cancellation IS NULL OR c.cancellation->>'status'='rejected')
)
SELECT jsonb_build_object(
 'averageFirstReplyMinutes',(SELECT CASE WHEN count(DISTINCT buyer_id)>=5 THEN round(avg(seconds)/300)::integer*5 END FROM replies),
 'onTimeDispatchPct',(SELECT CASE WHEN count(DISTINCT buyer_id)>=5 THEN round(100.0*count(*) FILTER(WHERE on_time)/count(*))::integer END FROM dispatches),
 'dispatchCount',(SELECT CASE WHEN count(DISTINCT buyer_id)>=5 THEN count(*) END FROM dispatches),
 'windowDays',90) FROM target
$$;
REVOKE ALL ON FUNCTION shop.storefront_store_metrics(uuid) FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
GRANT EXECUTE ON FUNCTION shop.storefront_store_metrics(uuid) TO eshop_public_app;
COMMIT;
