-- Extend the existing participant-scoped shipping transaction without changing existing shipments.
-- Tracking links are display-only; neither SQL nor the app makes outbound requests.
CREATE INDEX IF NOT EXISTS purchase_chat_buyer_shipped
 ON shop.purchase_chat_threads(buyer_id,milestone_at DESC,id) WHERE milestone='shipped';
CREATE OR REPLACE FUNCTION shop.purchase_chat_commerce_change(p_id uuid,p_action text,p_status text,p_data jsonb DEFAULT '{}'::jsonb) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 t shop.purchase_chat_threads%ROWTYPE; c shop.purchase_chat_commerce%ROWTYPE;
 actor uuid:=shop.purchase_chat_actor(); staff boolean; closed boolean; stamp timestamptz; outcome text; mutated boolean:=false;
 fee numeric; subtotal numeric; currency text; shipment jsonb; eta date; raw_eta text; carrier text; tracking text; tracking_url text;
 reason text; request_body jsonb; resolved jsonb; state text; kind text;
BEGIN
 IF actor IS NULL OR jsonb_typeof(p_data) IS DISTINCT FROM 'object' THEN RETURN 'invalid'; END IF;
 SELECT * INTO t FROM shop.purchase_chat_threads x WHERE id=p_id
  AND shop.purchase_chat_visible(x.buyer_id,x.seller_id,x.founder_id,x.store_id) FOR UPDATE;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 SELECT EXISTS(SELECT 1 FROM shop.purchase_chat_closures x WHERE x.thread_id=t.id) INTO closed;
 staff:=actor<>t.buyer_id AND ((actor=t.seller_id AND shop.purchase_chat_store_active(t.store_id,t.seller_id))
  OR (actor=t.founder_id AND shop.purchase_chat_founder_active(t.founder_id)));
 IF p_action='milestone' AND ((p_status='delivered' AND actor<>t.buyer_id) OR (p_status<>'delivered' AND NOT staff)) THEN RETURN 'forbidden'; END IF;
 IF p_action IN ('cancel','return') AND actor<>t.buyer_id THEN RETURN 'forbidden'; END IF;
 IF p_action IN ('renew_hold','resolve') AND NOT staff THEN RETURN 'forbidden'; END IF;
 PERFORM shop.purchase_chat_expire_one(t);
 SELECT * INTO c FROM shop.purchase_chat_commerce WHERE thread_id=t.id;
 stamp:=clock_timestamp();
 IF p_action='milestone' THEN
  IF c.cancellation->>'status' IN ('approved','pending') THEN RETURN 'invalid_step'; END IF;
  IF p_status='paid' AND t.milestone='awaiting_payment' AND c.hold_state='expired' THEN RETURN 'hold_expired'; END IF;
  IF closed AND t.milestone<>p_status THEN RETURN 'closed'; END IF;
  IF p_status='awaiting_payment' AND t.milestone='requested' AND NOT closed THEN
   IF p_data ? 'quote' AND (jsonb_typeof(p_data->'quote') IS DISTINCT FROM 'object' OR jsonb_typeof(p_data#>'{quote,shippingFee}') IS DISTINCT FROM 'number') THEN RETURN 'invalid'; END IF;
   fee:=coalesce((p_data#>>'{quote,shippingFee}')::numeric,0);
   IF fee<0 OR fee>1000000 OR fee<>round(fee,2) THEN RETURN 'invalid'; END IF;
   currency:=t.snapshot->>'currency';
   IF NOT coalesce(currency IN ('GBP','EUR','GEL','USD'),false) OR jsonb_typeof(t.snapshot->'price') IS DISTINCT FROM 'number' THEN RETURN 'invalid'; END IF;
   subtotal:=round((t.snapshot->>'price')::numeric*t.quantity,2);
   IF subtotal<0 OR subtotal>1000000000000 THEN RETURN 'invalid'; END IF;
   IF NOT shop.purchase_chat_inventory(t,'reserve') THEN RETURN 'stock_unavailable'; END IF;
   INSERT INTO shop.purchase_chat_commerce(thread_id,quote,hold_state,hold_expires_at)
   VALUES(t.id,jsonb_build_object('currency',currency,'subtotal',subtotal,'shippingFee',fee,'total',subtotal+fee),'active',stamp+interval '24 hours');
   mutated:=true;
  ELSIF p_status='awaiting_payment' AND p_data ? 'quote' AND c.quote IS NOT NULL AND p_data#>'{quote,shippingFee}' IS DISTINCT FROM c.quote->'shippingFee' THEN
   RETURN 'quote_locked';
  ELSIF p_status='paid' AND t.milestone='awaiting_payment' AND c.hold_state='active' THEN
   IF c.hold_expires_at<=clock_timestamp() THEN PERFORM shop.purchase_chat_expire_one(t);RETURN 'hold_expired'; END IF;
   PERFORM shop.purchase_chat_inventory(t,'commit');
   UPDATE shop.purchase_chat_commerce SET hold_state='committed' WHERE thread_id=t.id;
   mutated:=true;
  ELSIF p_status='shipped' AND t.milestone='preparing' THEN
   IF p_data ? 'shipment' THEN
    IF jsonb_typeof(p_data->'shipment') IS DISTINCT FROM 'object' THEN RETURN 'invalid'; END IF;
    carrier:=btrim(coalesce(p_data#>>'{shipment,carrier}',''));
    tracking:=btrim(coalesce(p_data#>>'{shipment,tracking}',''));
    tracking_url:=nullif(p_data#>>'{shipment,trackingUrl}','');
    raw_eta:=nullif(p_data#>>'{shipment,eta}','');
    IF length(carrier) NOT BETWEEN 1 AND 80 OR carrier ~ '[[:cntrl:]]'
     OR (tracking='' AND tracking_url IS NULL)
     OR (tracking<>'' AND tracking !~ '^[A-Za-z0-9][A-Za-z0-9 ._/-]{0,99}$')
     OR (tracking_url IS NOT NULL AND (
      length(tracking_url)>1500 OR tracking_url ~ '[[:space:][:cntrl:]]'
      OR strpos(tracking_url,chr(92))>0 OR tracking_url !~ '^https?://[A-Za-z0-9][A-Za-z0-9.-]*(:[0-9]{1,5})?([/?#][^[:space:][:cntrl:]]*)?$'
     )) THEN RETURN 'invalid'; END IF;
    IF raw_eta IS NOT NULL THEN
     IF raw_eta !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RETURN 'invalid'; END IF;
     BEGIN eta:=raw_eta::date; EXCEPTION WHEN datetime_field_overflow OR invalid_datetime_format THEN RETURN 'invalid'; END;
     IF eta<current_date OR eta>current_date+365 THEN RETURN 'invalid'; END IF;
    END IF;
    shipment:=jsonb_build_object('carrier',carrier,'tracking',tracking,'eta',eta);
    IF tracking_url IS NOT NULL THEN shipment:=shipment||jsonb_build_object('trackingUrl',tracking_url); END IF;
    INSERT INTO shop.purchase_chat_commerce(thread_id,shipment) VALUES(t.id,shipment)
     ON CONFLICT(thread_id) DO UPDATE SET shipment=EXCLUDED.shipment;
    mutated:=true;
   ELSIF c.quote IS NOT NULL THEN RETURN 'shipment_required'; END IF;
  END IF;
  outcome:=shop.apply_purchase_chat_milestone_legacy(p_id,p_status);
  IF outcome<>'ok' THEN
   IF mutated THEN RAISE EXCEPTION 'purchase chat participant changed mid-transition' USING ERRCODE='40001'; END IF;
   RETURN outcome;
  END IF;
  RETURN 'ok';
 END IF;
 IF p_action='renew_hold' THEN
  IF closed OR t.milestone<>'awaiting_payment' OR c.cancellation->>'status' IN ('pending','approved') THEN RETURN 'invalid_step'; END IF;
  IF c.hold_state='active' THEN RETURN 'ok'; END IF;
  IF c.hold_state IS DISTINCT FROM 'expired' THEN RETURN 'invalid_step'; END IF;
  IF NOT shop.purchase_chat_inventory(t,'reserve') THEN RETURN 'stock_unavailable'; END IF;
  UPDATE shop.purchase_chat_commerce SET hold_state='active',hold_expires_at=stamp+interval '24 hours' WHERE thread_id=t.id;
  PERFORM shop.purchase_chat_event(t,actor,'hold_renewed','პროდუქტი ხელახლა დაიჯავშნა 24 საათით. გადახდის თანხა არ შეცვლილა.');
  RETURN 'ok';
 END IF;
 IF p_action IN ('cancel','return') THEN
  IF jsonb_typeof(p_data->'reason') IS DISTINCT FROM 'string' THEN RETURN 'invalid'; END IF;
  reason:=btrim(p_data->>'reason');
  IF length(reason) NOT BETWEEN 1 AND 500 OR reason ~ '[[:cntrl:]]' THEN RETURN 'invalid'; END IF;
  IF p_action='cancel' THEN
   IF c.cancellation IS NOT NULL THEN
    IF c.cancellation->>'reason'=reason THEN RETURN 'ok'; END IF;
    RETURN 'invalid_step';
   END IF;
   IF closed OR t.milestone NOT IN ('requested','awaiting_payment','paid','preparing') THEN RETURN 'invalid_step'; END IF;
   state:=CASE WHEN t.milestone IN ('requested','awaiting_payment') THEN 'approved' ELSE 'pending' END;
   request_body:=jsonb_build_object('status',state,'reason',reason,'requestedAt',stamp,'resolvedAt',CASE WHEN state='approved' THEN stamp ELSE NULL END);
   IF c.hold_state='active' THEN
    PERFORM shop.purchase_chat_inventory(t,'release');
    UPDATE shop.purchase_chat_commerce SET hold_state='released' WHERE thread_id=t.id;
   END IF;
   INSERT INTO shop.purchase_chat_commerce(thread_id,cancellation) VALUES(t.id,request_body)
    ON CONFLICT(thread_id) DO UPDATE SET cancellation=EXCLUDED.cancellation;
   PERFORM shop.purchase_chat_event(t,actor,'cancel_'||CASE WHEN state='pending' THEN 'requested' ELSE 'approved' END,
    CASE WHEN state='pending' THEN 'მყიდველმა მოითხოვა გაუქმება. თანხა ავტომატურად არ დაბრუნებულა.' ELSE 'მყიდველმა გააუქმა გადაუხდელი შეკვეთა.' END);
   RETURN 'ok';
  END IF;
  IF c.return_request IS NOT NULL THEN
   IF c.return_request->>'reason'=reason THEN RETURN 'ok'; END IF;
   RETURN 'invalid_step';
  END IF;
  IF t.milestone<>'delivered' OR c.cancellation->>'status'='approved' THEN RETURN 'invalid_step'; END IF;
  request_body:=jsonb_build_object('status','pending','reason',reason,'requestedAt',stamp,'resolvedAt',NULL);
  INSERT INTO shop.purchase_chat_commerce(thread_id,return_request) VALUES(t.id,request_body)
   ON CONFLICT(thread_id) DO UPDATE SET return_request=EXCLUDED.return_request;
  PERFORM shop.purchase_chat_event(t,actor,'return_requested','მყიდველმა მოითხოვა დაბრუნება. მოთხოვნა განხილვის პროცესშია.');
  RETURN 'ok';
 END IF;
 IF p_action='resolve' THEN
  kind:=p_data->>'request';state:=p_data->>'decision';
  IF kind IS NULL OR state IS NULL OR kind NOT IN ('cancel','return') OR state NOT IN ('approved','rejected') THEN RETURN 'invalid'; END IF;
  request_body:=CASE WHEN kind='cancel' THEN c.cancellation ELSE c.return_request END;
  IF request_body->>'status'=state THEN RETURN 'ok'; END IF;
  IF request_body->>'status' IS DISTINCT FROM 'pending' THEN RETURN 'invalid_step'; END IF;
  resolved:=request_body||jsonb_build_object('status',state,'resolvedAt',stamp);
  IF kind='cancel' THEN
   UPDATE shop.purchase_chat_commerce SET cancellation=resolved WHERE thread_id=t.id;
  ELSE
   UPDATE shop.purchase_chat_commerce SET return_request=resolved WHERE thread_id=t.id;
  END IF;
  PERFORM shop.purchase_chat_event(t,actor,kind||'_'||state,CASE kind||'_'||state
   WHEN 'cancel_approved' THEN 'გაუქმების მოთხოვნა დამტკიცდა. თანხა ავტომატურად არ დაბრუნებულა.'
   WHEN 'cancel_rejected' THEN 'გაუქმების მოთხოვნა არ დამტკიცდა.'
   WHEN 'return_approved' THEN 'დაბრუნების მოთხოვნა დამტკიცდა. თანხა ავტომატურად არ დაბრუნებულა.'
   WHEN 'return_rejected' THEN 'დაბრუნების მოთხოვნა არ დამტკიცდა.' END);
  RETURN 'ok';
 END IF;
 RETURN 'invalid';
END $$;
REVOKE ALL ON FUNCTION shop.purchase_chat_commerce_change(uuid,text,text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.purchase_chat_commerce_change(uuid,text,text,jsonb) TO eshop_public_app;
