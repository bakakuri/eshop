CREATE TABLE IF NOT EXISTS shop.store_city_delivery_rates (
 store_id uuid NOT NULL REFERENCES shop.seller_stores(id), country text NOT NULL CHECK(country~'^[A-Z]{2}$'),
 city_key text NOT NULL CHECK(length(city_key) BETWEEN 1 AND 100), city text NOT NULL CHECK(length(city) BETWEEN 1 AND 100),
 method text NOT NULL CHECK(method IN ('courier','post','express')), currency text NOT NULL CHECK(currency IN ('GBP','EUR','GEL','USD')),
 fee_minor integer NOT NULL CHECK(fee_minor BETWEEN 0 AND 100000000), min_days integer NOT NULL CHECK(min_days BETWEEN 0 AND 365),
 max_days integer NOT NULL CHECK(max_days BETWEEN min_days AND 365), enabled boolean NOT NULL DEFAULT false,
 PRIMARY KEY(store_id,country,city_key,method,currency)
);
ALTER TABLE shop.store_city_delivery_rates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.store_city_delivery_rates FROM PUBLIC,eshop_public_app;
GRANT SELECT,INSERT,UPDATE(city,fee_minor,min_days,max_days,enabled) ON shop.store_city_delivery_rates TO eshop_owner_runtime;
DROP POLICY IF EXISTS store_city_delivery_manage ON shop.store_city_delivery_rates;
CREATE POLICY store_city_delivery_manage ON shop.store_city_delivery_rates TO eshop_owner_runtime USING (EXISTS (
 SELECT 1 FROM shop.seller_stores st JOIN shop.local_users u ON u.id=nullif(current_setting('eshop.city_rate_actor',true),'')::uuid
 WHERE st.id=store_city_delivery_rates.store_id AND st.status='approved' AND NOT u.blocked
 AND (st.owner_id=u.id OR (u.role='admin' AND u.is_founder))
));
CREATE OR REPLACE FUNCTION shop.store_city_delivery_quote(p_product text,p_country text,p_city text) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE sid uuid; curr text; options jsonb;
BEGIN
 IF p_product !~ '^[a-z0-9][a-z0-9_-]{0,159}$' OR p_country !~ '^[A-Z]{2}$' OR length(p_city) NOT BETWEEN 1 AND 100 THEN RETURN jsonb_build_object('status','unknown','options','[]'::jsonb); END IF;
 SELECT d.seller_id,p.currency INTO sid,curr FROM shop.catalog_products p
 JOIN shop.product_details d ON d.product_id=p.id JOIN shop.seller_stores st ON st.id=d.seller_id AND st.status='approved'
 WHERE p.id=p_product AND p.status='active' AND NOT d.is_demo AND p.payload->'demo' IS DISTINCT FROM 'true'::jsonb
 AND EXISTS(WITH RECURSIVE a AS (SELECT id,parent_id,enabled FROM shop.categories WHERE id=d.category_id
   UNION SELECT c.id,c.parent_id,c.enabled FROM shop.categories c JOIN a ON a.parent_id=c.id)
  SELECT 1 FROM a WHERE parent_id IS NULL AND NOT EXISTS(SELECT 1 FROM a WHERE NOT enabled));
 IF NOT FOUND THEN RETURN jsonb_build_object('status','not_configured','options','[]'::jsonb); END IF;
 SELECT jsonb_agg(jsonb_build_object('method',r.method,'currency',r.currency,'fee',r.fee_minor::numeric/100,
   'minDays',r.min_days,'maxDays',r.max_days) ORDER BY r.fee_minor,r.method) INTO options
 FROM shop.store_city_delivery_rates r WHERE store_id=sid AND country=p_country AND city_key=p_city AND currency=curr AND enabled;
 IF options IS NOT NULL THEN RETURN jsonb_build_object('status','available','options',options); END IF;
 RETURN jsonb_build_object('options','[]'::jsonb,'status',CASE
  WHEN EXISTS(SELECT 1 FROM shop.store_city_delivery_rates WHERE store_id=sid AND country=p_country AND city_key=p_city) THEN 'unavailable'
  WHEN EXISTS(SELECT 1 FROM shop.store_city_delivery_rates WHERE store_id=sid) THEN 'unknown'
  ELSE 'not_configured' END);
END $$;
REVOKE ALL ON FUNCTION shop.store_city_delivery_quote(text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.store_city_delivery_quote(text,text,text) TO eshop_public_app;
CREATE TABLE IF NOT EXISTS shop.purchase_chat_agreements (
 thread_id uuid PRIMARY KEY REFERENCES shop.purchase_chat_threads(id),
 delivery jsonb NOT NULL CHECK(jsonb_typeof(delivery)='object'),
 accepted_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE shop.purchase_chat_agreements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.purchase_chat_agreements FROM PUBLIC;
GRANT SELECT ON shop.purchase_chat_agreements TO eshop_public_app;
DROP POLICY IF EXISTS purchase_chat_agreement_participants ON shop.purchase_chat_agreements;
CREATE POLICY purchase_chat_agreement_participants ON shop.purchase_chat_agreements FOR SELECT TO eshop_public_app
 USING (EXISTS (SELECT 1 FROM shop.purchase_chat_threads t WHERE t.id=purchase_chat_agreements.thread_id));
CREATE OR REPLACE FUNCTION shop.accept_purchase_chat_delivery_agreement(p_id uuid,p_quote jsonb,p_terms jsonb) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t shop.purchase_chat_threads%ROWTYPE; actor uuid:=shop.purchase_chat_actor(); delivery jsonb; prior jsonb; outcome text;
 country text; city text; method text; conditions text; first_day date; last_day date;
BEGIN
 IF actor IS NULL OR jsonb_typeof(p_terms) IS DISTINCT FROM 'object' OR p_terms-'country'-'city'-'method'-'conditions'-'etaEarliest'-'etaLatest'<>'{}'::jsonb THEN RETURN 'invalid'; END IF;
 SELECT * INTO t FROM shop.purchase_chat_threads x WHERE id=p_id AND shop.purchase_chat_visible(x.buyer_id,x.seller_id,x.founder_id,x.store_id) FOR UPDATE;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 IF actor=t.buyer_id OR NOT ((actor=t.seller_id AND shop.purchase_chat_store_active(t.store_id,t.seller_id)) OR
  (actor=t.founder_id AND shop.purchase_chat_founder_active(t.founder_id))) THEN RETURN 'forbidden'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each(p_terms) WHERE jsonb_typeof(value) NOT IN ('string','null')) THEN RETURN 'invalid'; END IF;
 city:=nullif(btrim(coalesce(p_terms->>'city','')),'');country:=nullif(btrim(coalesce(p_terms->>'country','')),'');
 method:=nullif(btrim(coalesce(p_terms->>'method','')),'');conditions:=nullif(btrim(coalesce(p_terms->>'conditions','')),'');
 IF (city IS NULL)<>(country IS NULL) OR length(city)>100 OR city~'[[:cntrl:]]' OR country!~'^[A-Z]{2}$' OR
  method NOT IN ('courier','post','express','pickup') OR length(conditions)>500 OR conditions~'[[:cntrl:]]' THEN RETURN 'invalid'; END IF;
 IF (p_terms->>'etaEarliest' IS NULL)<>(p_terms->>'etaLatest' IS NULL) THEN RETURN 'invalid'; END IF;
 IF p_terms->>'etaEarliest' IS NOT NULL THEN
  IF p_terms->>'etaEarliest' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' OR p_terms->>'etaLatest' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RETURN 'invalid'; END IF;
  BEGIN first_day:=(p_terms->>'etaEarliest')::date;last_day:=(p_terms->>'etaLatest')::date;
  EXCEPTION WHEN datetime_field_overflow OR invalid_datetime_format THEN RETURN 'invalid'; END;
  IF last_day<first_day THEN RETURN 'invalid'; END IF;
 END IF;
 delivery:=jsonb_strip_nulls(jsonb_build_object('country',country,'city',city,'method',method,'conditions',conditions,'etaEarliest',first_day,'etaLatest',last_day));
 IF delivery='{}'::jsonb THEN RETURN 'invalid'; END IF;
 SELECT a.delivery INTO prior FROM shop.purchase_chat_agreements a WHERE a.thread_id=t.id;
 IF t.milestone<>'requested' AND prior IS DISTINCT FROM delivery THEN RETURN 'quote_locked'; END IF;
 IF t.milestone='requested' AND first_day IS NOT NULL AND (first_day<current_date OR last_day>current_date+365) THEN RETURN 'invalid'; END IF;
 outcome:=shop.purchase_chat_commerce_change(p_id,'milestone','awaiting_payment',jsonb_build_object('quote',p_quote));
 IF outcome<>'ok' THEN RETURN outcome; END IF;
 IF t.milestone='requested' THEN INSERT INTO shop.purchase_chat_agreements(thread_id,delivery) VALUES(t.id,delivery); END IF;
 RETURN 'ok';
END $$;
REVOKE ALL ON FUNCTION shop.accept_purchase_chat_delivery_agreement(uuid,jsonb,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.accept_purchase_chat_delivery_agreement(uuid,jsonb,jsonb) TO eshop_public_app;
