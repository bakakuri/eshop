BEGIN;
CREATE TABLE shop.growth_product_settings (
 product_id text PRIMARY KEY REFERENCES shop.catalog_products(id) ON DELETE CASCADE,
 negotiate boolean NOT NULL DEFAULT false, wholesale boolean NOT NULL DEFAULT false,
 en_title text CHECK(length(en_title) BETWEEN 1 AND 160),
 tier_qty integer CHECK(tier_qty BETWEEN 2 AND 1000000),
 tier_minor integer CHECK(tier_minor BETWEEN 1 AND 100000000),
 CHECK((tier_qty IS NULL)=(tier_minor IS NULL))
);
CREATE TABLE shop.growth_inquiries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id text NOT NULL REFERENCES shop.catalog_products(id) ON DELETE CASCADE,
 store_id uuid NOT NULL REFERENCES shop.seller_stores(id) ON DELETE CASCADE, buyer_id uuid NOT NULL REFERENCES shop.local_users(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('negotiate','wholesale')), quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 1000000),
 offer_minor integer CHECK(offer_minor BETWEEN 1 AND 100000000), currency text NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','consider','decline')),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 CHECK((kind='negotiate')=(offer_minor IS NOT NULL))
);
CREATE INDEX growth_seller_inquiry ON shop.growth_inquiries(store_id,created_at DESC);
CREATE INDEX growth_buyer_inquiry ON shop.growth_inquiries(buyer_id,created_at DESC);
CREATE UNIQUE INDEX growth_single_open_inquiry ON shop.growth_inquiries(buyer_id,product_id,store_id,kind) WHERE status='pending';
CREATE TABLE shop.growth_showcases (
 store_id uuid PRIMARY KEY REFERENCES shop.seller_stores(id) ON DELETE CASCADE,
 theme text NOT NULL CHECK(length(theme) BETWEEN 1 AND 100), enabled boolean NOT NULL DEFAULT false, sponsored boolean NOT NULL DEFAULT false
);
CREATE TABLE shop.growth_free_delivery (
 store_id uuid NOT NULL REFERENCES shop.seller_stores(id) ON DELETE CASCADE,
 city_key text NOT NULL CHECK(length(city_key) BETWEEN 1 AND 100),
 city_label text NOT NULL CHECK(length(city_label) BETWEEN 1 AND 100),
 currency text NOT NULL CHECK(currency IN ('GEL','EUR','GBP','USD')),
 minimum_minor integer NOT NULL CHECK(minimum_minor BETWEEN 1 AND 100000000),
 PRIMARY KEY(store_id,city_key,currency)
);
CREATE TABLE shop.growth_campaign_daily(
 day date NOT NULL, store_id uuid NOT NULL REFERENCES shop.seller_stores(id) ON DELETE CASCADE,
 opens integer NOT NULL DEFAULT 0, chats integer NOT NULL DEFAULT 0,
 PRIMARY KEY(day,store_id)
);
ALTER TABLE shop.growth_product_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.growth_inquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.growth_showcases ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.growth_free_delivery ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.growth_campaign_daily ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.growth_product_settings,shop.growth_inquiries,shop.growth_showcases,shop.growth_campaign_daily,shop.growth_free_delivery FROM PUBLIC,eshop_public_app,eshop_owner_runtime,eshop_app;

CREATE FUNCTION shop.marketplace_growth(p_action text,p jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_actor(); product text:=p->>'product'; s uuid; owner uuid; store_key uuid; offer_minor integer;
 settings shop.growth_product_settings%ROWTYPE; product_currency text; items jsonb; found_user boolean; captured integer;
 is_founder boolean; q integer; new_id uuid; filter_status text:=coalesce(p->>'status','all');
BEGIN
 SELECT u.is_founder AND u.role='admin' INTO is_founder FROM shop.local_users u WHERE u.id=a AND NOT u.blocked;
 found_user:=FOUND;
 IF NOT found_user THEN a:=NULL; END IF;
 IF length(product)>160 OR product!~'^[a-z0-9][a-z0-9_-]*$' THEN RETURN jsonb_build_object('error','invalid'); END IF;
 IF p_action='showcases' THEN
  SELECT coalesce(jsonb_agg(x),'[]'::jsonb) INTO items FROM (
   SELECT st.id,st.name,sc.theme,sc.sponsored,
    (SELECT pd.product_id FROM shop.product_details pd WHERE pd.seller_id=st.id AND shop.storefront_public_product(pd.product_id) ORDER BY pd.product_id LIMIT 1) AS product
   FROM shop.growth_showcases sc JOIN shop.seller_stores st ON st.id=sc.store_id
   WHERE sc.enabled AND shop.community_public_store(sc.store_id) ORDER BY st.id LIMIT 30
  ) x; RETURN jsonb_build_object('showcases',items);
 END IF;
 IF p_action IN ('product','submit','track_open','track_chat','threshold') THEN
  s:=shop.community_product_store(product);
  SELECT st.owner_id INTO owner FROM shop.seller_stores st WHERE st.id=s;
  IF s IS NULL THEN RETURN jsonb_build_object('error','unavailable'); END IF;
  SELECT * INTO settings FROM shop.growth_product_settings g WHERE g.product_id=product;
  SELECT currency INTO product_currency FROM shop.catalog_products WHERE id=product;
 END IF;
 IF p_action IN ('track_open','track_chat') THEN
  IF p->>'campaign' IS DISTINCT FROM s::text OR NOT EXISTS(SELECT 1 FROM shop.growth_showcases WHERE store_id=s AND enabled)
  THEN RETURN jsonb_build_object('ok',true); END IF;
  IF p_action='track_chat' AND (a IS NULL OR NOT EXISTS(
   SELECT 1 FROM shop.purchase_chat_threads t WHERE t.id::text=p->>'thread' AND t.product_id=product
   AND t.buyer_id=a AND t.store_id=s AND t.created_at>=statement_timestamp()-interval '10 minutes'
  )) THEN RETURN jsonb_build_object('error','forbidden'); END IF;
  DELETE FROM shop.growth_campaign_daily WHERE store_id=s AND day<(statement_timestamp() AT TIME ZONE 'UTC')::date-89;
  INSERT INTO shop.growth_campaign_daily(day,store_id,opens,chats) VALUES ((statement_timestamp() AT TIME ZONE 'UTC')::date,s,(p_action='track_open')::int,(p_action='track_chat')::int)
  ON CONFLICT(day,store_id) DO UPDATE SET opens=least(1000000,growth_campaign_daily.opens+excluded.opens),
   chats=least(1000000,growth_campaign_daily.chats+excluded.chats);
  RETURN jsonb_build_object('ok',true);
 END IF;
 IF p_action='threshold' THEN
  SELECT coalesce(jsonb_agg(x),'[]'::jsonb) INTO items FROM (
   SELECT city_label AS city,minimum_minor AS "minimumMinor",currency FROM shop.growth_free_delivery WHERE store_id=s AND currency=product_currency
   ORDER BY city_key LIMIT 30
  ) x;
  RETURN jsonb_build_object('thresholds',items,'storeName',(SELECT name FROM shop.seller_stores WHERE id=s));
 END IF;
 IF p_action='product' THEN
  SELECT coalesce(jsonb_agg(x),'[]'::jsonb) INTO items FROM (
   SELECT i.kind,i.status,i.quantity,i.offer_minor AS "offerMinor",i.currency FROM shop.growth_inquiries i
   WHERE i.buyer_id=a AND i.product_id=product AND i.store_id=s ORDER BY i.created_at DESC LIMIT 10
  ) x;
  RETURN jsonb_build_object('negotiate',coalesce(settings.negotiate,false),'wholesale',coalesce(settings.wholesale,false),
   'titleEn',settings.en_title,'tierQty',settings.tier_qty,'tierMinor',settings.tier_minor,'currency',product_currency,
   'canAsk',a IS NOT NULL AND a<>owner,'inquiries',items);
 END IF;
 IF a IS NULL THEN RETURN jsonb_build_object('error','unauthorized'); END IF;
 IF p_action='submit' THEN
  IF a=owner THEN RETURN jsonb_build_object('error','forbidden'); END IF;
  IF NOT coalesce(CASE p->>'kind' WHEN 'negotiate' THEN settings.negotiate WHEN 'wholesale' THEN settings.wholesale ELSE false END,false)
   THEN RETURN jsonb_build_object('error','forbidden'); END IF;
  IF coalesce(p->>'quantity','')!~'^[1-9][0-9]{0,6}$' THEN RETURN jsonb_build_object('error','invalid'); END IF;
  q:=(p->>'quantity')::int;
  IF p->>'kind'='negotiate' THEN
   IF coalesce(p->>'offerMinor','')!~'^[1-9][0-9]{0,8}$' THEN RETURN jsonb_build_object('error','invalid'); END IF;
   offer_minor:=(p->>'offerMinor')::int;
  END IF;
  IF q>1000000 OR offer_minor>100000000 THEN RETURN jsonb_build_object('error','invalid'); END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('easyshop:growth-inquiry:'||a::text,0));
  IF (SELECT count(*) FROM shop.growth_inquiries WHERE buyer_id=a AND created_at>=statement_timestamp()-interval '24 hours')>=10
    THEN RETURN jsonb_build_object('error','rate_limit'); END IF;
  INSERT INTO shop.growth_inquiries(buyer_id,store_id,product_id,kind,quantity,offer_minor,currency)
   VALUES(a,s,product,p->>'kind',q,offer_minor,product_currency) ON CONFLICT DO NOTHING RETURNING id INTO new_id;
  IF new_id IS NULL THEN RETURN jsonb_build_object('error','duplicate'); END IF;
  RETURN jsonb_build_object('ok',true,'id',new_id);
 END IF;
 IF p_action IN ('founder','sponsor') THEN
  IF NOT is_founder THEN RETURN jsonb_build_object('error','forbidden'); END IF;
  IF p_action='sponsor' THEN
   IF jsonb_typeof(p->'sponsored') IS DISTINCT FROM 'boolean' THEN RETURN jsonb_build_object('error','invalid'); END IF;
   IF NOT EXISTS(SELECT 1 FROM shop.growth_showcases g WHERE g.enabled AND g.store_id::text=p->>'store' AND shop.community_public_store(g.store_id))
    THEN RETURN jsonb_build_object('error','unavailable'); END IF;
   UPDATE shop.growth_showcases SET sponsored=(p->>'sponsored')::boolean WHERE store_id::text=p->>'store';
   RETURN jsonb_build_object('ok',true);
  END IF;
  SELECT coalesce(jsonb_agg(x),'[]'::jsonb) INTO items FROM (
   SELECT st.id,st.name,sh.theme,sh.sponsored,coalesce(sum(i.opens),0)::int AS opens,coalesce(sum(i.chats),0)::int AS chats
   FROM shop.growth_showcases sh JOIN shop.seller_stores st ON st.id=sh.store_id LEFT JOIN shop.growth_campaign_daily i
   ON i.store_id=sh.store_id AND i.day>=(statement_timestamp() AT TIME ZONE 'UTC')::date-29
   WHERE sh.enabled AND shop.community_public_store(sh.store_id) GROUP BY st.id,st.name,sh.theme,sh.sponsored ORDER BY st.id LIMIT 100
  ) x; RETURN jsonb_build_object('showcases',items);
 END IF;
 SELECT st.id INTO store_key FROM shop.seller_stores st WHERE st.owner_id=a AND shop.community_public_store(st.id);
 IF store_key IS NULL THEN RETURN jsonb_build_object('error','forbidden'); END IF;
 IF p_action='seller' THEN
  SELECT coalesce(jsonb_agg(x),'[]'::jsonb) INTO items FROM (
    SELECT i.id,i.product_id AS product,i.kind,i.quantity,i.offer_minor AS "offerMinor",i.currency,i.status,
       i.created_at AS "createdAt"
    FROM shop.growth_inquiries i WHERE i.store_id=store_key ORDER BY i.created_at DESC LIMIT 50
  ) x;
  RETURN jsonb_build_object('inquiries',items,'store',store_key,
   'thresholds',(SELECT coalesce(jsonb_agg(x),'[]'::jsonb) FROM (
     SELECT city_label AS city,currency,minimum_minor AS "minimumMinor" FROM shop.growth_free_delivery WHERE store_id=store_key ORDER BY city_key,currency LIMIT 30
   ) x),
   'showcase',(SELECT jsonb_build_object('theme',sc.theme,'enabled',sc.enabled,'sponsored',sc.sponsored) FROM shop.growth_showcases sc WHERE sc.store_id=store_key),
   'products',(SELECT coalesce(jsonb_agg(x),'[]'::jsonb) FROM (
     SELECT c.id,c.payload->>'title' AS title,c.currency,coalesce(g.negotiate,false) AS negotiate,coalesce(g.wholesale,false) AS wholesale,
     g.tier_qty AS "tierQty",g.tier_minor AS "tierMinor",g.en_title AS "titleEn"
     FROM shop.product_details d JOIN shop.catalog_products c ON c.id=d.product_id LEFT JOIN shop.growth_product_settings g ON g.product_id=c.id
     WHERE d.seller_id=store_key AND NOT d.is_demo ORDER BY c.id LIMIT 100
   ) x));
 END IF;
 IF p_action='export' THEN
  IF filter_status NOT IN ('all','active','draft','archived','inactive') THEN RETURN jsonb_build_object('error','invalid'); END IF;
  SELECT coalesce(jsonb_agg(x),'[]'::jsonb) INTO items FROM (
   SELECT c.id,c.payload->>'title' AS title,g.en_title AS "titleEn",c.status,c.payload->>'price' AS price,c.currency
   FROM shop.catalog_products c JOIN shop.product_details d ON d.product_id=c.id LEFT JOIN shop.growth_product_settings g ON g.product_id=c.id
   WHERE d.seller_id=store_key AND NOT d.is_demo AND (filter_status='all' OR c.status=filter_status)
   AND c.id>coalesce(p->>'after','') ORDER BY c.id LIMIT 1001
  ) x;
  RETURN jsonb_build_object('rows',items);
 END IF;
 IF p_action='settings' THEN
  IF NOT EXISTS(SELECT 1 FROM shop.product_details d WHERE d.product_id=product AND d.seller_id=store_key AND NOT d.is_demo)
   THEN RETURN jsonb_build_object('error','unavailable'); END IF;
  IF jsonb_typeof(p->'negotiate') IS DISTINCT FROM 'boolean' OR jsonb_typeof(p->'wholesale') IS DISTINCT FROM 'boolean'
   OR (p->>'titleEn') IS NOT NULL AND (length(btrim(p->>'titleEn')) NOT BETWEEN 1 AND 160 OR p->>'titleEn'~'[[:cntrl:]]')
   OR ((p->>'tierQty') IS NULL)<>((p->>'tierMinor') IS NULL)
   OR (p->>'tierQty') IS NOT NULL AND (p->>'tierQty'!~'^[0-9]{1,7}$' OR p->>'tierMinor'!~'^[0-9]{1,9}$')
   THEN RETURN jsonb_build_object('error','invalid'); END IF;
  q:=(p->>'tierQty')::int; offer_minor:=(p->>'tierMinor')::int;
  IF q NOT BETWEEN 2 AND 1000000 OR offer_minor NOT BETWEEN 1 AND 100000000 OR
    offer_minor IS NOT NULL AND NOT EXISTS(SELECT 1 FROM shop.catalog_products c WHERE c.id=product AND c.price*100>offer_minor)
    THEN RETURN jsonb_build_object('error','invalid'); END IF;
  INSERT INTO shop.growth_product_settings(product_id,negotiate,wholesale,en_title,tier_qty,tier_minor)
   VALUES(product,(p->>'negotiate')::boolean,(p->>'wholesale')::boolean,btrim(p->>'titleEn'),q,offer_minor)
  ON CONFLICT(product_id) DO UPDATE SET negotiate=excluded.negotiate,wholesale=excluded.wholesale,
   en_title=excluded.en_title,tier_qty=excluded.tier_qty,tier_minor=excluded.tier_minor;
  RETURN jsonb_build_object('ok',true);
 END IF;
 IF p_action='threshold_set' THEN
  IF coalesce(length(btrim(p->>'city')),0) NOT BETWEEN 1 AND 100 OR p->>'city'~'[[:cntrl:]]'
   OR coalesce(p->>'currency','') NOT IN ('GEL','GBP','EUR','USD')
   OR coalesce(p->>'minimumMinor','')!~'^[0-9]{1,9}$' THEN RETURN jsonb_build_object('error','invalid'); END IF;
  offer_minor:=(p->>'minimumMinor')::int;
  IF offer_minor>100000000 THEN RETURN jsonb_build_object('error','invalid'); END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('easyshop:growth-threshold:'||store_key::text,0));
  IF offer_minor=0 THEN
   DELETE FROM shop.growth_free_delivery g WHERE g.store_id=store_key AND g.city_key=lower(btrim(p->>'city')) AND g.currency=p->>'currency';
  ELSE
   IF (SELECT count(*) FROM shop.growth_free_delivery WHERE store_id=store_key)>=30
    AND NOT EXISTS(SELECT 1 FROM shop.growth_free_delivery g WHERE g.store_id=store_key AND g.city_key=lower(btrim(p->>'city')) AND g.currency=p->>'currency')
    THEN RETURN jsonb_build_object('error','rate_limit'); END IF;
   INSERT INTO shop.growth_free_delivery(store_id,city_key,city_label,currency,minimum_minor)
     VALUES(store_key,lower(btrim(p->>'city')),btrim(p->>'city'),p->>'currency',offer_minor)
   ON CONFLICT(store_id,city_key,currency) DO UPDATE SET city_label=excluded.city_label,minimum_minor=excluded.minimum_minor;
  END IF;
  RETURN jsonb_build_object('ok',true);
 END IF;
 IF p_action='showcase' THEN
  IF coalesce(length(btrim(p->>'theme')),0) NOT BETWEEN 1 AND 100 OR p->>'theme'~'[[:cntrl:]]'
   OR jsonb_typeof(p->'enabled') IS DISTINCT FROM 'boolean' THEN RETURN jsonb_build_object('error','invalid'); END IF;
  INSERT INTO shop.growth_showcases(store_id,theme,enabled) VALUES(store_key,btrim(p->>'theme'),(p->>'enabled')::boolean)
  ON CONFLICT(store_id) DO UPDATE SET theme=excluded.theme,enabled=excluded.enabled;
  RETURN jsonb_build_object('ok',true);
 END IF;
 IF p_action='decide' THEN
  IF coalesce(p->>'decision','') NOT IN ('consider','decline') THEN RETURN jsonb_build_object('error','invalid'); END IF;
  UPDATE shop.growth_inquiries SET status=p->>'decision' WHERE store_id=store_key AND id::text=p->>'id' AND status='pending';
  GET DIAGNOSTICS captured=ROW_COUNT;
  IF captured=0 THEN RETURN jsonb_build_object('error','unavailable'); END IF;
  RETURN jsonb_build_object('ok',true);
 END IF;
 RETURN jsonb_build_object('error','invalid');
END;
$$;
REVOKE ALL ON FUNCTION shop.marketplace_growth(text,jsonb) FROM PUBLIC,eshop_owner_runtime,eshop_app;
GRANT EXECUTE ON FUNCTION shop.marketplace_growth(text,jsonb) TO eshop_public_app;
CREATE FUNCTION shop.growth_public_titles(p_ids text[]) RETURNS TABLE(id text,title text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$ SELECT g.product_id,g.en_title FROM shop.growth_product_settings g
 WHERE cardinality(p_ids)<=250 AND g.product_id=ANY(p_ids) AND g.en_title IS NOT NULL AND shop.storefront_public_product(g.product_id) $$;
REVOKE ALL ON FUNCTION shop.growth_public_titles(text[]) FROM PUBLIC,eshop_owner_runtime,eshop_app;
GRANT EXECUTE ON FUNCTION shop.growth_public_titles(text[]) TO eshop_public_app;
COMMIT;
