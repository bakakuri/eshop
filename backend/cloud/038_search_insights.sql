-- Private saved searches and tightly bounded, anonymous search-quality rollups.
CREATE TABLE IF NOT EXISTS shop.saved_storefront_search (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 account_id uuid NOT NULL REFERENCES shop.local_users(id) ON DELETE CASCADE,
 query text NOT NULL CHECK(length(query)<=80),
 query_key text NOT NULL CHECK(length(query_key)<=100),
 category text NOT NULL CHECK(category~'^[a-z0-9][a-z0-9_-]{0,159}$'),
 discounts_only boolean NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 alerts_since timestamptz,
 CHECK (query<>'' OR category<>'all' OR discounts_only),
 UNIQUE(account_id,query_key,category,discounts_only)
);
CREATE INDEX IF NOT EXISTS saved_storefront_search_account ON shop.saved_storefront_search(account_id,created_at DESC,id);
CREATE TABLE IF NOT EXISTS shop.storefront_first_publication (
 product_id text PRIMARY KEY,
 published_at timestamptz NOT NULL,
 snapshot jsonb CHECK(snapshot IS NULL OR jsonb_typeof(snapshot)='object')
);
CREATE INDEX IF NOT EXISTS storefront_first_publication_time ON shop.storefront_first_publication(published_at,product_id);
-- Do not replay old active/archived listings, or drafts known to have been published before rollout.
INSERT INTO shop.storefront_first_publication(product_id,published_at)
SELECT p.id,'-infinity'::timestamptz FROM shop.catalog_products p
WHERE p.status<>'draft' OR EXISTS(SELECT 1 FROM shop.admin_audit a WHERE a.target=p.id AND a.action='seller.product.publish')
ON CONFLICT(product_id) DO NOTHING;
CREATE TABLE IF NOT EXISTS shop.saved_storefront_search_seen (
 search_id uuid NOT NULL REFERENCES shop.saved_storefront_search(id) ON DELETE CASCADE,
 product_id text NOT NULL,
 matched boolean NOT NULL,
 found_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 read_at timestamptz,
 PRIMARY KEY(search_id,product_id),
 CHECK(matched OR read_at IS NULL)
);
CREATE INDEX IF NOT EXISTS saved_storefront_search_alerts ON shop.saved_storefront_search_seen(search_id,found_at DESC,product_id) WHERE matched;
CREATE TABLE IF NOT EXISTS shop.storefront_zero_result_days (
 day date NOT NULL,
 topic text NOT NULL CHECK(topic IN ('smartphone','tablet','laptop','headphones','speaker','camera','monitor','shoes','dress','bag','perfume','watch','sofa','printer','console','washing_machine')),
 category text NOT NULL CHECK(category IN ('all','electronics','fashion')),
 discounts_only boolean NOT NULL,
 total bigint NOT NULL CHECK(total>0),
 PRIMARY KEY(day,topic,category,discounts_only)
);
ALTER TABLE shop.saved_storefront_search ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.saved_storefront_search_seen ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.storefront_first_publication ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.storefront_zero_result_days ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.saved_storefront_search,shop.saved_storefront_search_seen,shop.storefront_first_publication,shop.storefront_zero_result_days FROM PUBLIC,eshop_public_app;
CREATE OR REPLACE FUNCTION shop.storefront_search_actor() RETURNS uuid
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$ SELECT nullif(current_setting('eshop.search_tools_actor',true),'')::uuid $$;
CREATE OR REPLACE FUNCTION shop.storefront_search_category(p_category text) RETURNS boolean
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$ SELECT p_category='all' OR EXISTS(SELECT 1 FROM shop.categories c WHERE c.id=p_category AND c.parent_id IS NULL AND c.enabled) $$;
CREATE OR REPLACE FUNCTION shop.storefront_search_actor_enabled() RETURNS boolean
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$ SELECT EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=shop.storefront_search_actor() AND NOT u.blocked) $$;
CREATE OR REPLACE FUNCTION shop.storefront_search_discount(p_payload jsonb,p_price numeric) RETURNS boolean
 LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path=''
AS $$ SELECT CASE WHEN jsonb_typeof(p_payload->'oldPrice')='number' THEN (p_payload->>'oldPrice')::numeric>p_price ELSE false END $$;

CREATE OR REPLACE FUNCTION shop.storefront_search_publication_trigger() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
BEGIN
 IF NEW.status<>'active' THEN RETURN NULL; END IF;
 IF TG_OP='UPDATE' AND OLD.status='active' THEN RETURN NULL; END IF;
 BEGIN
  INSERT INTO shop.storefront_first_publication(product_id,published_at,snapshot)
  VALUES(NEW.id,clock_timestamp(),jsonb_build_object(
  'title',left(NEW.title,240),'name',left(NEW.payload->>'name',240),'brand',left(NEW.brand,160),
  'sku',left(NEW.payload->>'sku',160),'model',left(NEW.payload->>'model',160),
  'category',NEW.category,'discount',shop.storefront_search_discount(NEW.payload,NEW.price)))
  ON CONFLICT(product_id) DO NOTHING;
 EXCEPTION WHEN OTHERS THEN
  -- Search alerts should never make a listing publication fail.
  RAISE WARNING 'ShopEasy search publication tracking deferred (%).',SQLSTATE;
 END;
 RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS storefront_search_record_publication ON shop.catalog_products;
CREATE TRIGGER storefront_search_record_publication AFTER INSERT OR UPDATE OF payload ON shop.catalog_products
 FOR EACH ROW EXECUTE FUNCTION shop.storefront_search_publication_trigger();

CREATE OR REPLACE FUNCTION shop.storefront_search_save(p_query text,p_key text,p_category text,p_discounts boolean,p_alerts boolean) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_search_actor();
BEGIN
 IF NOT shop.storefront_search_actor_enabled() THEN RETURN 'unauthorized'; END IF;
 IF p_query IS NULL OR p_key IS NULL OR length(p_query)>80 OR length(p_key)>100 OR p_discounts IS NULL OR p_alerts IS NULL
 OR p_category IS NULL OR NOT shop.storefront_search_category(p_category) OR (p_query='' AND p_category='all' AND NOT p_discounts)
 OR (p_query<>'' AND p_category<>'all') THEN RETURN 'invalid'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('eshop:saved-search:'||a::text));
 IF EXISTS(SELECT 1 FROM shop.saved_storefront_search s WHERE s.account_id=a AND s.query_key=p_key AND s.category=p_category AND s.discounts_only=p_discounts)
 THEN RETURN 'already_saved'; END IF;
 IF (SELECT count(*) FROM shop.saved_storefront_search WHERE account_id=a)>=20 THEN RETURN 'limit'; END IF;
 INSERT INTO shop.saved_storefront_search(account_id,query,query_key,category,discounts_only,alerts_since)
 VALUES(a,p_query,p_key,p_category,p_discounts,CASE WHEN p_alerts THEN clock_timestamp() END);
 RETURN 'ok';
END $$;
CREATE OR REPLACE FUNCTION shop.storefront_search_change(p_id uuid,p_action text,p_enabled boolean,p_product text) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_search_actor();
BEGIN
 IF NOT shop.storefront_search_actor_enabled() THEN RETURN 'unauthorized'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('eshop:saved-search:'||a::text));
 IF p_action='remove' THEN
  DELETE FROM shop.saved_storefront_search WHERE id=p_id AND account_id=a;
 ELSIF p_action='alerts' AND p_enabled IS NOT NULL THEN
  UPDATE shop.saved_storefront_search SET alerts_since=CASE WHEN p_enabled THEN coalesce(alerts_since,clock_timestamp()) END
  WHERE id=p_id AND account_id=a;
 ELSIF p_action='seen' AND p_product IS NOT NULL THEN
  UPDATE shop.saved_storefront_search_seen h SET read_at=coalesce(read_at,clock_timestamp())
  FROM shop.saved_storefront_search s WHERE s.account_id=a AND s.id=h.search_id AND h.product_id=p_product AND h.matched
   AND EXISTS(SELECT 1 FROM shop.saved_storefront_search owned JOIN shop.saved_storefront_search_seen hit ON hit.search_id=owned.id
     WHERE owned.id=p_id AND owned.account_id=a AND hit.product_id=p_product AND hit.matched);
 ELSE RETURN 'invalid';
 END IF;
 IF NOT FOUND THEN RETURN 'unavailable'; END IF;
 RETURN 'ok';
END $$;

CREATE OR REPLACE FUNCTION shop.storefront_search_reconcile_candidates() RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_search_actor();
BEGIN
 IF NOT shop.storefront_search_actor_enabled() THEN RETURN NULL; END IF;
 -- One poll per account at a time; the lock prevents duplicate match/advance work.
 PERFORM pg_advisory_xact_lock(hashtext('eshop:saved-search:'||a::text));
 DELETE FROM shop.saved_storefront_search_seen h USING shop.saved_storefront_search s
 WHERE s.account_id=a AND s.id=h.search_id AND h.found_at<statement_timestamp()-interval '45 days';
 RETURN coalesce((SELECT jsonb_agg(q) FROM (
  SELECT s.id,s.query,s.alerts_since AS "alertsSince",coalesce((SELECT jsonb_agg(z) FROM (
   SELECT p.id,left(p.title,240) AS title,left(p.payload->>'name',240) AS name,left(p.brand,160) AS brand,
    left(p.payload->>'sku',160) AS sku,left(p.payload->>'model',160) AS model,pub.snapshot
   FROM shop.storefront_first_publication pub JOIN shop.catalog_products p ON p.id=pub.product_id
   WHERE pub.snapshot IS NOT NULL AND pub.published_at>s.alerts_since AND pub.published_at>=statement_timestamp()-interval '30 days'
    AND (s.category='all' OR (p.category=s.category AND pub.snapshot->>'category'=s.category))
    AND (NOT s.discounts_only OR (pub.snapshot->'discount'='true'::jsonb AND shop.storefront_search_discount(p.payload,p.price)))
    AND shop.storefront_restockable(p.id)
    AND NOT EXISTS(SELECT 1 FROM shop.saved_storefront_search_seen h WHERE h.search_id=s.id AND h.product_id=p.id)
   ORDER BY pub.published_at,p.id LIMIT 40
  ) z),'[]'::jsonb) AS candidates
  FROM shop.saved_storefront_search s
  WHERE s.account_id=a AND s.alerts_since IS NOT NULL AND shop.storefront_search_category(s.category)
  ORDER BY s.created_at DESC,s.id LIMIT 20
 ) q),'[]'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION shop.storefront_search_reconcile_commit(p_status jsonb) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_search_actor();
BEGIN
 IF NOT shop.storefront_search_actor_enabled() OR jsonb_typeof(p_status)<>'array' OR jsonb_array_length(p_status)>800 THEN RETURN; END IF;
 INSERT INTO shop.saved_storefront_search_seen(search_id,product_id,matched)
 SELECT s.id,p.id,v.matched
 FROM jsonb_to_recordset(p_status) AS v(search_id uuid,product_id text,matched boolean)
 JOIN shop.saved_storefront_search s ON s.id=v.search_id AND s.account_id=a AND s.alerts_since IS NOT NULL
 JOIN shop.storefront_first_publication pub ON pub.product_id=v.product_id AND pub.published_at>s.alerts_since
 JOIN shop.catalog_products p ON p.id=v.product_id
 WHERE v.matched IS NOT NULL AND pub.snapshot IS NOT NULL AND (s.category='all' OR (p.category=s.category AND pub.snapshot->>'category'=s.category))
  AND (NOT s.discounts_only OR (pub.snapshot->'discount'='true'::jsonb AND shop.storefront_search_discount(p.payload,p.price)))
  AND shop.storefront_restockable(p.id)
 ON CONFLICT(search_id,product_id) DO NOTHING;
END $$;

CREATE OR REPLACE FUNCTION shop.storefront_search_saved(p_summary boolean DEFAULT false) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_search_actor(); n bigint;
BEGIN
 IF NOT shop.storefront_search_actor_enabled() THEN RETURN NULL; END IF;
 SELECT count(DISTINCT h.product_id) INTO n FROM shop.saved_storefront_search s JOIN shop.saved_storefront_search_seen h ON h.search_id=s.id
 WHERE s.account_id=a AND h.found_at>=s.alerts_since AND h.matched AND h.read_at IS NULL AND shop.storefront_restockable(h.product_id);
 IF p_summary THEN RETURN jsonb_build_object('unread',n); END IF;
 RETURN jsonb_build_object('unread',n,
  'saved',coalesce((SELECT jsonb_agg(q ORDER BY q."createdAt" DESC,q.id) FROM (
   SELECT s.id,s.query,s.category,coalesce(c.title,'ყველა კატეგორია') AS "categoryLabel",s.discounts_only AS "discounted",
    s.alerts_since IS NOT NULL AS "alerts",s.created_at AS "createdAt",shop.storefront_search_category(s.category) AS "valid"
   FROM shop.saved_storefront_search s LEFT JOIN shop.categories c ON c.id=s.category WHERE s.account_id=a
  ) q),'[]'::jsonb),
  'notices',coalesce((SELECT jsonb_agg(q ORDER BY q."createdAt" DESC,q."productId") FROM (SELECT dedup.* FROM (
   SELECT DISTINCT ON (h.product_id) h.product_id AS "productId",left(p.title,160) AS title,
    s.id AS "searchId",s.query AS query,h.found_at AS "createdAt",h.read_at IS NOT NULL AS "read"
   FROM shop.saved_storefront_search s JOIN shop.saved_storefront_search_seen h ON h.search_id=s.id
   JOIN shop.catalog_products p ON p.id=h.product_id
   WHERE s.account_id=a AND h.matched AND h.found_at>=s.alerts_since AND shop.storefront_restockable(p.id)
   ORDER BY h.product_id,h.read_at NULLS FIRST,h.found_at DESC
  ) dedup ORDER BY dedup."read",dedup."createdAt" DESC,dedup."productId" LIMIT 100
  ) q),'[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION shop.storefront_zero_match_input(p_category text,p_discount boolean) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
BEGIN
 IF NOT shop.storefront_search_actor_enabled() OR p_category NOT IN ('all','electronics','fashion')
 OR NOT shop.storefront_search_category(p_category) OR p_discount IS NULL THEN RETURN NULL; END IF;
 RETURN coalesce((SELECT jsonb_agg(q) FROM (
  SELECT p.id,left(p.title,240) AS title,left(p.payload->>'name',240) AS name,left(p.brand,160) AS brand,
   left(p.payload->>'sku',160) AS sku,left(p.payload->>'model',160) AS model
  FROM shop.catalog_products p
  WHERE (p_category='all' OR p.category=p_category) AND (NOT p_discount OR shop.storefront_search_discount(p.payload,p.price))
   AND shop.storefront_public_product(p.id)
  LIMIT 1001
 ) q),'[]'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION shop.storefront_zero_add(p_topic text,p_category text,p_discount boolean) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE today date:=(clock_timestamp() AT TIME ZONE 'UTC')::date;
BEGIN
 IF NOT shop.storefront_search_actor_enabled() THEN RETURN 'unauthorized'; END IF;
 IF p_topic NOT IN ('smartphone','tablet','laptop','headphones','speaker','camera','monitor','shoes','dress','bag','perfume','watch','sofa','printer','console','washing_machine')
 OR p_category NOT IN ('all','electronics','fashion') OR p_discount IS NULL OR p_category IS NULL OR p_topic IS NULL
 OR NOT shop.storefront_search_category(p_category) THEN RETURN 'invalid'; END IF;
 INSERT INTO shop.storefront_zero_result_days(day,topic,category,discounts_only,total)
 VALUES(today,p_topic,p_category,p_discount,1)
 ON CONFLICT(day,topic,category,discounts_only) DO UPDATE SET total=shop.storefront_zero_result_days.total+1;
 DELETE FROM shop.storefront_zero_result_days WHERE day<today-45;
 RETURN 'ok';
END $$;

CREATE OR REPLACE FUNCTION shop.storefront_zero_analytics() RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
BEGIN
 IF NOT shop.storefront_founder(shop.storefront_search_actor()) THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('days',30,'minimum',5,'topics',coalesce((
  SELECT jsonb_agg(q ORDER BY q.total DESC,q.topic,q.category) FROM (
   SELECT a.topic,a.category,a.discounts_only AS discounted,sum(a.total)::bigint AS total
   FROM shop.storefront_zero_result_days a WHERE a.day>=(statement_timestamp() AT TIME ZONE 'UTC')::date-29
   GROUP BY a.topic,a.category,a.discounts_only HAVING sum(a.total)>=5 AND count(*)>=2
   LIMIT 100
  ) q),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION shop.storefront_search_actor(),shop.storefront_search_category(text),shop.storefront_search_actor_enabled(),
 shop.storefront_search_discount(jsonb,numeric),shop.storefront_search_publication_trigger(),shop.storefront_search_save(text,text,text,boolean,boolean),
 shop.storefront_search_change(uuid,text,boolean,text),shop.storefront_search_reconcile_candidates(),shop.storefront_search_reconcile_commit(jsonb),
 shop.storefront_search_saved(boolean),shop.storefront_zero_match_input(text,boolean),shop.storefront_zero_add(text,text,boolean),
 shop.storefront_zero_analytics() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.storefront_search_save(text,text,text,boolean,boolean),shop.storefront_search_change(uuid,text,boolean,text),
 shop.storefront_search_reconcile_candidates(),shop.storefront_search_reconcile_commit(jsonb),shop.storefront_search_saved(boolean),
 shop.storefront_zero_match_input(text,boolean),shop.storefront_zero_add(text,text,boolean),shop.storefront_zero_analytics()
 TO eshop_public_app;
