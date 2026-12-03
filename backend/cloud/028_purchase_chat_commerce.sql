-- Private commerce metadata and transaction-owned inventory holds.
CREATE TABLE IF NOT EXISTS shop.purchase_chat_commerce (
 thread_id uuid PRIMARY KEY REFERENCES shop.purchase_chat_threads(id),
 quote jsonb, hold_state text CHECK(hold_state IN ('active','expired','committed','released')), hold_expires_at timestamptz,
 shipment jsonb, cancellation jsonb, return_request jsonb
);
ALTER TABLE shop.purchase_chat_commerce ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.purchase_chat_commerce FROM PUBLIC;
GRANT SELECT ON shop.purchase_chat_commerce TO eshop_public_app;
DROP POLICY IF EXISTS purchase_chat_commerce_visible ON shop.purchase_chat_commerce;
CREATE POLICY purchase_chat_commerce_visible ON shop.purchase_chat_commerce FOR SELECT TO eshop_public_app
 USING (EXISTS (SELECT 1 FROM shop.purchase_chat_threads t WHERE t.id=purchase_chat_commerce.thread_id));
CREATE INDEX IF NOT EXISTS purchase_chat_holds_due ON shop.purchase_chat_commerce(hold_expires_at,thread_id) WHERE hold_state='active';
ALTER TABLE shop.purchase_chat_messages ADD COLUMN IF NOT EXISTS commerce_event text;
CREATE OR REPLACE FUNCTION shop.purchase_chat_inventory(t shop.purchase_chat_threads, op text) RETURNS boolean
 LANGUAGE plpgsql SET search_path='' AS $$
DECLARE p shop.product_inventory%ROWTYPE; v shop.variant_inventory%ROWTYPE; vid bigint; variant_value text:=t.snapshot->>'variantId';
BEGIN
 IF op NOT IN ('reserve','release','commit') THEN RAISE EXCEPTION 'invalid purchase chat inventory operation'; END IF;
 IF variant_value IS NOT NULL THEN
  IF variant_value !~ '^[1-9][0-9]{0,18}$' THEN
   IF op='reserve' THEN RETURN false; END IF;
   RAISE EXCEPTION 'purchase chat variant hold invalid';
  END IF;
  IF variant_value::numeric>9223372036854775807 THEN
   IF op='reserve' THEN RETURN false; END IF;
   RAISE EXCEPTION 'purchase chat variant hold invalid';
  END IF;
  vid:=variant_value::bigint;
 END IF;
 SELECT * INTO p FROM shop.product_inventory WHERE product_id=t.product_id FOR UPDATE;
 IF NOT FOUND THEN IF op='reserve' THEN RETURN false; END IF; RAISE EXCEPTION 'purchase chat product hold missing'; END IF;
 IF op='reserve' AND (p.on_hand-p.reserved<t.quantity OR NOT EXISTS(
  SELECT 1 FROM shop.catalog_products cp JOIN shop.product_details d ON d.product_id=cp.id
  WHERE cp.id=t.product_id AND cp.status='active' AND NOT d.is_demo AND cp.payload->'demo' IS DISTINCT FROM 'true'::jsonb AND d.seller_id=t.store_id
  AND NOT EXISTS (WITH RECURSIVE ancestry AS (
       SELECT id,parent_id,enabled FROM shop.categories WHERE id=d.category_id
       UNION SELECT c.id,c.parent_id,c.enabled FROM shop.categories c JOIN ancestry a ON c.id=a.parent_id
      ) SELECT 1 FROM ancestry WHERE NOT enabled)
 )) THEN RETURN false; END IF;
 IF op='reserve' AND EXISTS (
  SELECT 1 FROM jsonb_array_elements(coalesce(t.snapshot->'selected','[]'::jsonb)) sel
  WHERE NOT EXISTS (SELECT 1 FROM shop.option_values ov WHERE ov.product_id=t.product_id
   AND ov.group_id=sel->>'groupId' AND ov.value=sel->>'valueId')
 ) THEN RETURN false; END IF;
 IF op='reserve' AND EXISTS (
  SELECT 1 FROM shop.option_values ov
  JOIN jsonb_array_elements(coalesce(t.snapshot->'selected','[]'::jsonb)) sel
   ON ov.group_id=sel->>'groupId' AND ov.value=sel->>'valueId'
  WHERE ov.product_id=t.product_id AND ov.stock_limit IS NOT NULL AND
   (vid IS NULL OR ov.stock_limit<t.quantity::bigint+p.reserved::bigint)
 ) THEN RETURN false; END IF;
 IF vid IS NOT NULL THEN
  SELECT i.* INTO v FROM shop.variant_inventory i JOIN shop.variants vr ON vr.id=i.variant_id AND vr.product_id=i.product_id
   WHERE i.variant_id=vid AND i.product_id=t.product_id AND (op<>'reserve' OR vr.enabled) FOR UPDATE OF i;
  IF NOT FOUND THEN IF op='reserve' THEN RETURN false; END IF; RAISE EXCEPTION 'purchase chat variant hold missing'; END IF;
  IF op='reserve' AND v.on_hand-v.reserved<t.quantity THEN RETURN false; END IF;
  IF op<>'reserve' AND v.reserved<t.quantity THEN RAISE EXCEPTION 'purchase chat variant hold deficit'; END IF;
 END IF;
 IF op<>'reserve' AND p.reserved<t.quantity THEN RAISE EXCEPTION 'purchase chat product hold deficit'; END IF;
 UPDATE shop.product_inventory SET reserved=reserved+CASE WHEN op='reserve' THEN t.quantity ELSE -t.quantity END,
  on_hand=on_hand-CASE WHEN op='commit' THEN t.quantity ELSE 0 END,updated_at=clock_timestamp() WHERE product_id=t.product_id;
 IF vid IS NOT NULL THEN
  UPDATE shop.variant_inventory SET reserved=reserved+CASE WHEN op='reserve' THEN t.quantity ELSE -t.quantity END,
   on_hand=on_hand-CASE WHEN op='commit' THEN t.quantity ELSE 0 END WHERE variant_id=vid;
 END IF;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION shop.purchase_chat_inventory(shop.purchase_chat_threads,text) FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
CREATE OR REPLACE FUNCTION shop.purchase_chat_event(t shop.purchase_chat_threads, who uuid, event text, body text) RETURNS void
 LANGUAGE plpgsql SET search_path='' AS $$
DECLARE stamp timestamptz:=clock_timestamp();
BEGIN
 INSERT INTO shop.purchase_chat_messages(thread_id,sender_id,body,created_at,commerce_event) VALUES(t.id,who,body,stamp,event);
 UPDATE shop.purchase_chat_threads SET updated_at=greatest(updated_at,stamp) WHERE id=t.id;
END $$;
REVOKE ALL ON FUNCTION shop.purchase_chat_event(shop.purchase_chat_threads,uuid,text,text) FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
CREATE OR REPLACE FUNCTION shop.purchase_chat_expire_one(t shop.purchase_chat_threads) RETURNS boolean
 LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 UPDATE shop.purchase_chat_commerce SET hold_state='expired'
  WHERE thread_id=t.id AND hold_state='active' AND hold_expires_at<=clock_timestamp();
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM shop.purchase_chat_inventory(t,'release');
 PERFORM shop.purchase_chat_event(t,t.founder_id,'hold_expired','გადახდის ვადა ამოიწურა. პროდუქტი აღარ არის დაჯავშნილი.');
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION shop.purchase_chat_expire_one(shop.purchase_chat_threads) FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
CREATE OR REPLACE FUNCTION shop.expire_purchase_chat_holds(p_limit integer DEFAULT 40) RETURNS integer
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t shop.purchase_chat_threads%ROWTYPE; n integer:=0;
BEGIN
 FOR t IN SELECT x.* FROM shop.purchase_chat_threads x JOIN shop.purchase_chat_commerce c ON c.thread_id=x.id
  WHERE c.hold_state='active' AND c.hold_expires_at<=statement_timestamp()
  ORDER BY x.product_id,c.hold_expires_at,x.id LIMIT least(greatest(coalesce(p_limit,40),1),100) FOR UPDATE OF x SKIP LOCKED
 LOOP IF shop.purchase_chat_expire_one(t) THEN n:=n+1; END IF; END LOOP;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION shop.expire_purchase_chat_holds(integer) FROM PUBLIC,eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.expire_purchase_chat_holds(integer) TO eshop_owner_runtime;

DO $$ BEGIN
 IF to_regprocedure('shop.apply_purchase_chat_milestone_legacy(uuid,text)') IS NULL THEN
  ALTER FUNCTION shop.apply_purchase_chat_milestone(uuid,text) RENAME TO apply_purchase_chat_milestone_legacy;
 END IF;
END $$;
REVOKE ALL ON FUNCTION shop.apply_purchase_chat_milestone_legacy(uuid,text) FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
CREATE OR REPLACE FUNCTION shop.purchase_chat_commerce_change(p_id uuid,p_action text,p_status text,p_data jsonb DEFAULT '{}'::jsonb) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 t shop.purchase_chat_threads%ROWTYPE; c shop.purchase_chat_commerce%ROWTYPE;
 actor uuid:=shop.purchase_chat_actor(); staff boolean; closed boolean; stamp timestamptz; outcome text; mutated boolean:=false;
 fee numeric; subtotal numeric; currency text; shipment jsonb; eta date; raw_eta text; carrier text; tracking text;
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
    raw_eta:=nullif(p_data#>>'{shipment,eta}','');
    IF length(carrier) NOT BETWEEN 1 AND 80 OR carrier ~ '[[:cntrl:]]' OR tracking !~ '^[A-Za-z0-9][A-Za-z0-9 ._/-]{0,99}$' THEN RETURN 'invalid'; END IF;
    IF raw_eta IS NOT NULL THEN
     IF raw_eta !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RETURN 'invalid'; END IF;
     BEGIN eta:=raw_eta::date; EXCEPTION WHEN datetime_field_overflow OR invalid_datetime_format THEN RETURN 'invalid'; END;
     IF eta<current_date OR eta>current_date+365 THEN RETURN 'invalid'; END IF;
    END IF;
    shipment:=jsonb_build_object('carrier',carrier,'tracking',tracking,'eta',eta);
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
-- Before production code is switched, old clients keep their existing milestone flow.
-- They cannot bypass a tracked hold on orders accepted by the new application.
CREATE OR REPLACE FUNCTION shop.apply_purchase_chat_milestone(p_id uuid,p_status text) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t shop.purchase_chat_threads%ROWTYPE;
BEGIN
 SELECT * INTO t FROM shop.purchase_chat_threads x WHERE x.id=p_id
  AND shop.purchase_chat_visible(x.buyer_id,x.seller_id,x.founder_id,x.store_id) FOR UPDATE;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 IF EXISTS(SELECT 1 FROM shop.purchase_chat_commerce c WHERE c.thread_id=t.id) THEN
  RETURN shop.purchase_chat_commerce_change(p_id,'milestone',p_status,'{}'::jsonb);
 END IF;
 RETURN shop.apply_purchase_chat_milestone_legacy(p_id,p_status);
END $$;
REVOKE ALL ON FUNCTION shop.apply_purchase_chat_milestone(uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.apply_purchase_chat_milestone(uuid,text) TO eshop_public_app;
DROP POLICY IF EXISTS purchase_chat_closure_founder ON shop.purchase_chat_closures;
CREATE POLICY purchase_chat_closure_founder ON shop.purchase_chat_closures FOR INSERT TO eshop_public_app
 WITH CHECK (founder_id=shop.purchase_chat_actor() AND shop.purchase_chat_founder_active(founder_id)
   AND EXISTS (SELECT 1 FROM shop.purchase_chat_threads t LEFT JOIN shop.purchase_chat_commerce c ON c.thread_id=t.id
    WHERE t.id=purchase_chat_closures.thread_id AND t.founder_id=purchase_chat_closures.founder_id
      AND (t.milestone IN ('requested','delivered') OR c.cancellation->>'status'='approved')));
