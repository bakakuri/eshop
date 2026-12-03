-- Private in-app price watches for saved favorites and buyer-initiated listing reports.
CREATE TABLE IF NOT EXISTS shop.storefront_price_watch (
 account_id uuid NOT NULL,
 product_id text NOT NULL,
 currency text NOT NULL CHECK(currency IN ('GBP','EUR','GEL','USD')),
 low_price numeric(14,2) NOT NULL CHECK(low_price BETWEEN 0 AND 1000000),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 PRIMARY KEY(account_id,product_id),
 FOREIGN KEY(account_id,product_id) REFERENCES shop.user_wishlist(user_id,product_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS storefront_price_watch_product ON shop.storefront_price_watch(product_id,account_id);
CREATE TABLE IF NOT EXISTS shop.storefront_price_notice (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 account_id uuid NOT NULL,
 product_id text NOT NULL,
 currency text NOT NULL CHECK(currency IN ('GBP','EUR','GEL','USD')),
 previous_price numeric(14,2) NOT NULL,
 new_price numeric(14,2) NOT NULL CHECK(new_price>=0 AND new_price<previous_price AND previous_price<=1000000),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 read_at timestamptz,
 FOREIGN KEY(account_id,product_id) REFERENCES shop.storefront_price_watch(account_id,product_id) ON DELETE CASCADE,
 UNIQUE(account_id,product_id,currency,new_price)
);
CREATE INDEX IF NOT EXISTS storefront_price_notice_account ON shop.storefront_price_notice(account_id,created_at DESC,id);
CREATE INDEX IF NOT EXISTS storefront_price_notice_unread ON shop.storefront_price_notice(account_id) WHERE read_at IS NULL;

CREATE TABLE IF NOT EXISTS shop.storefront_listing_report (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 reporter_id uuid REFERENCES shop.local_users(id) ON DELETE SET NULL,
 product_id text NOT NULL CHECK(length(product_id) BETWEEN 1 AND 160),
 reason text NOT NULL CHECK(reason IN ('misleading','counterfeit','prohibited','inappropriate','other')),
 details text NOT NULL DEFAULT '' CHECK(length(details)<=1000 AND (reason<>'other' OR length(btrim(details))>=5)),
 snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot)='object'),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','resolved','dismissed')),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 resolved_at timestamptz,
 resolved_by uuid REFERENCES shop.local_users(id) ON DELETE SET NULL,
 resolution_note text CHECK(length(resolution_note)<=500),
 CHECK ((status='pending' AND resolved_at IS NULL) OR (status<>'pending' AND resolved_at IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS storefront_report_one_pending ON shop.storefront_listing_report(reporter_id,product_id) WHERE status='pending';
CREATE INDEX IF NOT EXISTS storefront_report_account_recent ON shop.storefront_listing_report(reporter_id,created_at DESC,product_id);
CREATE INDEX IF NOT EXISTS storefront_report_pending_queue ON shop.storefront_listing_report(created_at,id) WHERE status='pending';
CREATE INDEX IF NOT EXISTS storefront_report_resolved_queue ON shop.storefront_listing_report(resolved_at DESC,id) WHERE status<>'pending';

ALTER TABLE shop.storefront_price_watch ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.storefront_price_notice ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.storefront_listing_report ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.storefront_price_watch,shop.storefront_price_notice,shop.storefront_listing_report FROM PUBLIC,eshop_public_app;
CREATE OR REPLACE FUNCTION shop.storefront_signals_actor() RETURNS uuid
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$ SELECT nullif(current_setting('eshop.signals_actor',true),'')::uuid $$;
CREATE OR REPLACE FUNCTION shop.storefront_signals_account(a uuid) RETURNS boolean
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$ SELECT EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=a AND NOT u.blocked) $$;

CREATE OR REPLACE FUNCTION shop.storefront_price_refresh(p_product text,p_account uuid) RETURNS void
 LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $$
DECLARE item_price numeric; item_currency text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM shop.storefront_price_watch w WHERE w.product_id=p_product AND (p_account IS NULL OR w.account_id=p_account))
 OR NOT shop.storefront_restockable(p_product) THEN RETURN; END IF;
 SELECT p.price,p.currency INTO item_price,item_currency FROM shop.catalog_products p WHERE p.id=p_product;
 IF NOT FOUND OR item_price NOT BETWEEN 0 AND 1000000 OR item_currency NOT IN ('GBP','EUR','GEL','USD') THEN RETURN; END IF;
 WITH targets AS MATERIALIZED (
  SELECT w.account_id,w.currency,w.low_price FROM shop.storefront_price_watch w
  JOIN shop.local_users u ON u.id=w.account_id AND NOT u.blocked
  WHERE w.product_id=p_product AND (p_account IS NULL OR w.account_id=p_account)
  AND (w.currency<>item_currency OR w.low_price>item_price)
  ORDER BY w.account_id LIMIT 250 FOR UPDATE OF w SKIP LOCKED
 ), updated AS (
  UPDATE shop.storefront_price_watch w SET currency=item_currency,low_price=item_price
  FROM targets t WHERE w.account_id=t.account_id AND w.product_id=p_product
  RETURNING w.account_id,t.currency AS old_currency,t.low_price AS old_price
 )
 INSERT INTO shop.storefront_price_notice(account_id,product_id,currency,previous_price,new_price)
 SELECT v.account_id,p_product,item_currency,v.old_price,item_price FROM updated v
 WHERE v.old_currency=item_currency AND v.old_price>item_price
 ON CONFLICT(account_id,product_id,currency,new_price) DO NOTHING;
END $$;

CREATE OR REPLACE FUNCTION shop.storefront_price_changed() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
BEGIN
 BEGIN
  PERFORM shop.storefront_price_refresh(NEW.id,NULL);
 EXCEPTION WHEN OTHERS THEN
  -- A private alert is noncritical to a listing save; the buyer inbox reconciles.
  RAISE WARNING 'ShopEasy price alert reconciliation deferred (%).',SQLSTATE;
 END;
 RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS storefront_price_changed ON shop.catalog_products;
CREATE TRIGGER storefront_price_changed AFTER UPDATE OF payload ON shop.catalog_products FOR EACH ROW
 WHEN (OLD.price IS DISTINCT FROM NEW.price OR OLD.currency IS DISTINCT FROM NEW.currency OR OLD.status IS DISTINCT FROM NEW.status)
 EXECUTE FUNCTION shop.storefront_price_changed();

CREATE OR REPLACE FUNCTION shop.storefront_signals_product(p_product text) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_signals_actor(); answer jsonb;
BEGIN
 IF NOT shop.storefront_signals_account(a) OR NOT shop.storefront_public_product(p_product) THEN RETURN NULL; END IF;
 SELECT jsonb_build_object(
  'favorite',EXISTS(SELECT 1 FROM shop.user_wishlist f WHERE f.user_id=a AND f.product_id=p_product),
  'watching',EXISTS(SELECT 1 FROM shop.storefront_price_watch w WHERE w.account_id=a AND w.product_id=p_product),
  'watchEligible',shop.storefront_restockable(p_product),
  'canReport',NOT shop.storefront_founder(a) AND NOT EXISTS(
   SELECT 1 FROM shop.product_details d JOIN shop.seller_stores s ON s.id=d.seller_id WHERE d.product_id=p_product AND s.owner_id=a
  ),
  'reportCooldown',EXISTS(SELECT 1 FROM shop.storefront_listing_report r
   WHERE r.reporter_id=a AND r.product_id=p_product AND (r.status='pending' OR r.created_at>statement_timestamp()-interval '24 hours')),
  'reportStatus',(SELECT r.status FROM shop.storefront_listing_report r
   WHERE r.reporter_id=a AND r.product_id=p_product ORDER BY r.created_at DESC,r.id LIMIT 1)
 ) INTO answer;
 RETURN answer;
END $$;

CREATE OR REPLACE FUNCTION shop.storefront_signals_favorites() RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_signals_actor();
BEGIN
 IF NOT shop.storefront_signals_account(a) THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('watched',coalesce((
  SELECT jsonb_agg(w.product_id ORDER BY w.product_id) FROM shop.storefront_price_watch w WHERE w.account_id=a
 ),'[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION shop.storefront_price_change(p_product text,p_action text) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_signals_actor(); item_price numeric; item_currency text;
BEGIN
 IF NOT shop.storefront_signals_account(a) THEN RETURN 'unauthorized'; END IF;
 IF p_action='unwatch' THEN
  DELETE FROM shop.storefront_price_watch WHERE account_id=a AND product_id=p_product;
  RETURN 'ok';
 END IF;
 IF p_action IS DISTINCT FROM 'watch' THEN RETURN 'invalid'; END IF;
 -- Same lock order as catalog price updates: product row before watch row.
 SELECT p.price,p.currency INTO item_price,item_currency FROM shop.catalog_products p WHERE p.id=p_product FOR SHARE;
 IF NOT FOUND OR NOT shop.storefront_restockable(p_product) THEN RETURN 'unavailable'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('eshop:price-watch:'||a::text));
 PERFORM 1 FROM shop.user_wishlist f WHERE f.user_id=a AND f.product_id=p_product FOR KEY SHARE;
 IF NOT FOUND THEN RETURN 'favorite_required'; END IF;
 IF EXISTS(SELECT 1 FROM shop.storefront_price_watch WHERE account_id=a AND product_id=p_product) THEN RETURN 'ok'; END IF;
 IF (SELECT count(*) FROM shop.storefront_price_watch WHERE account_id=a)>=100 THEN RETURN 'watch_limit'; END IF;
 INSERT INTO shop.storefront_price_watch(account_id,product_id,currency,low_price)
 VALUES(a,p_product,item_currency,item_price) ON CONFLICT DO NOTHING;
 RETURN 'ok';
END $$;

CREATE OR REPLACE FUNCTION shop.storefront_price_read(p_id uuid) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_signals_actor();
BEGIN
 IF NOT shop.storefront_signals_account(a) THEN RETURN 'unauthorized'; END IF;
 UPDATE shop.storefront_price_notice n SET read_at=coalesce(read_at,statement_timestamp()) WHERE n.id=p_id AND n.account_id=a;
 IF NOT FOUND THEN RETURN 'unavailable'; END IF;
 RETURN 'ok';
END $$;

CREATE OR REPLACE FUNCTION shop.storefront_price_inbox(p_summary boolean DEFAULT false) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_signals_actor(); watch_row record; answer jsonb; unread_count bigint;
BEGIN
 IF NOT shop.storefront_signals_account(a) THEN RETURN NULL; END IF;
 -- Browser reads also reconcile reductions missed by the bounded save trigger.
 IF NOT p_summary THEN
  FOR watch_row IN SELECT x.product_id FROM shop.storefront_price_watch x JOIN shop.catalog_products p ON p.id=x.product_id
   WHERE x.account_id=a AND (x.currency<>p.currency OR x.low_price>p.price) ORDER BY x.product_id
  LOOP PERFORM shop.storefront_price_refresh(watch_row.product_id,a); END LOOP;
 END IF;
 SELECT count(*) INTO unread_count FROM shop.storefront_price_notice n
 WHERE n.account_id=a AND n.read_at IS NULL AND shop.storefront_public_product(n.product_id);
 IF p_summary THEN RETURN jsonb_build_object('unread',unread_count); END IF;
 SELECT jsonb_build_object(
  'unread',unread_count,
  'notices',coalesce((SELECT jsonb_agg(q ORDER BY q."createdAt" DESC,q.id) FROM (
   SELECT n.id,n.product_id AS "productId",left(p.title,160) AS title,n.currency,
    n.previous_price AS "previousPrice",n.new_price AS "newPrice",
    n.created_at AS "createdAt",n.read_at IS NOT NULL AS "read",
    true AS "listed"
   FROM shop.storefront_price_notice n JOIN shop.catalog_products p ON p.id=n.product_id
   WHERE n.account_id=a AND shop.storefront_public_product(n.product_id)
   ORDER BY (n.read_at IS NOT NULL),n.created_at DESC,n.id LIMIT 60
  ) q),'[]'::jsonb),
  'watches',coalesce((SELECT jsonb_agg(q ORDER BY q.title,q."productId") FROM (
   SELECT w.product_id AS "productId",CASE WHEN v.listed THEN left(p.title,160) END AS title,v.listed
   FROM shop.storefront_price_watch w JOIN shop.catalog_products p ON p.id=w.product_id
   CROSS JOIN LATERAL (SELECT shop.storefront_public_product(w.product_id) AS listed) v
   WHERE w.account_id=a
  ) q),'[]'::jsonb)
 ) INTO answer;
 RETURN answer;
END $$;

CREATE OR REPLACE FUNCTION shop.storefront_report_add(p_product text,p_reason text,p_details text) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_signals_actor(); snap jsonb; txt text:=btrim(coalesce(p_details,''));
BEGIN
 IF NOT shop.storefront_signals_account(a) THEN RETURN 'unauthorized'; END IF;
 IF shop.storefront_founder(a) THEN RETURN 'report_forbidden'; END IF;
 IF p_reason IS NULL OR p_reason NOT IN ('misleading','counterfeit','prohibited','inappropriate','other')
 OR length(txt)>1000 OR (p_reason='other' AND length(txt)<5) THEN RETURN 'invalid'; END IF;
 IF NOT shop.storefront_public_product(p_product) THEN RETURN 'unavailable'; END IF;
 SELECT jsonb_build_object('title',left(p.title,160),'sku',left(coalesce(d.sku,''),100),
  'price',p.price,'currency',p.currency,'categoryId',d.category_id,'store',left(coalesce(s.name,''),120))
 INTO snap
 FROM shop.catalog_products p JOIN shop.product_details d ON d.product_id=p.id
 LEFT JOIN shop.seller_stores s ON s.id=d.seller_id
 WHERE p.id=p_product AND (s.owner_id IS NULL OR s.owner_id<>a) FOR SHARE OF p,d;
 IF NOT FOUND THEN RETURN 'report_forbidden'; END IF;
 IF NOT shop.storefront_public_product(p_product) THEN RETURN 'unavailable'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('eshop:listing-report:'||a::text));
 IF EXISTS(SELECT 1 FROM shop.storefront_listing_report r WHERE r.reporter_id=a AND r.product_id=p_product
  AND (r.status='pending' OR r.created_at>statement_timestamp()-interval '24 hours')) THEN RETURN 'report_exists'; END IF;
 IF (SELECT count(*) FROM shop.storefront_listing_report r WHERE r.reporter_id=a AND r.created_at>statement_timestamp()-interval '24 hours')>=10 THEN RETURN 'report_limit'; END IF;
 INSERT INTO shop.storefront_listing_report(reporter_id,product_id,reason,details,snapshot)
 VALUES(a,p_product,p_reason,txt,snap);
 RETURN 'ok';
END $$;

CREATE OR REPLACE FUNCTION shop.storefront_report_queue() RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
BEGIN
 IF NOT shop.storefront_founder(shop.storefront_signals_actor()) THEN RETURN NULL; END IF;
 RETURN jsonb_build_object(
  'pending',coalesce((SELECT jsonb_agg(q ORDER BY q."createdAt",q.id) FROM (
   SELECT r.id,r.product_id AS "productId",r.reason,r.details,r.snapshot,r.created_at AS "createdAt",
    shop.storefront_public_product(r.product_id) AS "listed"
   FROM shop.storefront_listing_report r WHERE r.status='pending'
   ORDER BY r.created_at,r.id LIMIT 60
  ) q),'[]'::jsonb),
  'closed',coalesce((SELECT jsonb_agg(q ORDER BY q."resolvedAt" DESC,q.id) FROM (
   SELECT r.id,r.product_id AS "productId",r.reason,r.details,r.snapshot,r.created_at AS "createdAt",r.resolved_at AS "resolvedAt",
    r.status,r.resolution_note AS "resolutionNote",shop.storefront_public_product(r.product_id) AS "listed"
   FROM shop.storefront_listing_report r WHERE r.status<>'pending'
   ORDER BY r.resolved_at DESC,r.id LIMIT 20
  ) q),'[]'::jsonb)
 );
END $$;

CREATE OR REPLACE FUNCTION shop.storefront_report_resolve(p_id uuid,p_outcome text,p_note text) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_signals_actor();
BEGIN
 IF NOT shop.storefront_founder(a) THEN RETURN 'founder_required'; END IF;
 IF p_outcome IS NULL OR p_outcome NOT IN ('resolved','dismissed') OR length(coalesce(p_note,''))>500 THEN RETURN 'invalid'; END IF;
 UPDATE shop.storefront_listing_report SET status=p_outcome,resolved_at=statement_timestamp(),resolved_by=a,
  resolution_note=nullif(btrim(coalesce(p_note,'')),'') WHERE id=p_id AND status='pending';
 IF NOT FOUND THEN RETURN 'unavailable'; END IF;
 INSERT INTO shop.admin_audit(actor_id,action,target) VALUES (a,'storefront.report.'||p_outcome,p_id::text);
 RETURN 'ok';
END $$;

REVOKE ALL ON FUNCTION shop.storefront_signals_actor(),shop.storefront_signals_account(uuid),shop.storefront_price_refresh(text,uuid),shop.storefront_price_changed(),
 shop.storefront_signals_product(text),shop.storefront_signals_favorites(),shop.storefront_price_change(text,text),shop.storefront_price_read(uuid),
 shop.storefront_price_inbox(boolean),shop.storefront_report_add(text,text,text),shop.storefront_report_queue(),shop.storefront_report_resolve(uuid,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.storefront_signals_product(text),shop.storefront_signals_favorites(),shop.storefront_price_change(text,text),
 shop.storefront_price_read(uuid),shop.storefront_price_inbox(boolean),shop.storefront_report_add(text,text,text),shop.storefront_report_queue(),
 shop.storefront_report_resolve(uuid,text,text) TO eshop_public_app;
