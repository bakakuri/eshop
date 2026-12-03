-- Additive, hosted only. Run as the database migration administrator.
-- Test/simulated checkout never writes catalog_verified_paid_at. A future real,
-- verified payment integration may set it only after successful capture.
ALTER TABLE shop.local_orders ADD COLUMN catalog_verified_paid_at timestamptz;
CREATE INDEX shop_catalog_paid_orders_recent
 ON shop.local_orders(catalog_verified_paid_at) WHERE catalog_verified_paid_at IS NOT NULL AND status<>'cancelled';

CREATE TABLE shop.catalog_category_view_days (
 day date NOT NULL,
 root_id text NOT NULL REFERENCES shop.categories(id) ON DELETE CASCADE,
 visits bigint NOT NULL CHECK (visits>0),
 PRIMARY KEY(day,root_id)
);
CREATE TABLE shop.catalog_category_view_seen (
 day date NOT NULL,
 visitor_key text NOT NULL CHECK (visitor_key ~ '^[0-9a-f]{64}$'),
 root_id text NOT NULL REFERENCES shop.categories(id) ON DELETE CASCADE,
 PRIMARY KEY(day,visitor_key,root_id)
);
CREATE TABLE shop.catalog_category_view_maintenance (
 singleton boolean PRIMARY KEY CHECK (singleton),
 ran_on date NOT NULL
);
INSERT INTO shop.catalog_category_view_maintenance VALUES (true,DATE '2000-01-01');

ALTER TABLE shop.catalog_category_view_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.catalog_category_view_seen ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.catalog_category_view_maintenance ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.catalog_category_view_days,shop.catalog_category_view_seen,shop.catalog_category_view_maintenance FROM PUBLIC;

-- The functions never inherit a general application/administrator login.
-- No service receives this role's password or a membership grant.
CREATE ROLE eshop_catalog_popularity NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT eshop_catalog_popularity TO CURRENT_USER;
GRANT USAGE,CREATE ON SCHEMA shop TO eshop_catalog_popularity;
GRANT SELECT (id,parent_id,enabled) ON shop.categories TO eshop_catalog_popularity;
GRANT SELECT (product_id,root_id,is_demo) ON shop.product_details TO eshop_catalog_popularity;
GRANT SELECT (id,status,catalog_verified_paid_at) ON shop.local_orders TO eshop_catalog_popularity;
GRANT SELECT (order_id,product_id,quantity) ON shop.local_order_lines TO eshop_catalog_popularity;
GRANT SELECT,INSERT,UPDATE,DELETE ON shop.catalog_category_view_days TO eshop_catalog_popularity;
GRANT SELECT,INSERT,DELETE ON shop.catalog_category_view_seen TO eshop_catalog_popularity;
GRANT SELECT,UPDATE ON shop.catalog_category_view_maintenance TO eshop_catalog_popularity;
CREATE POLICY eshop_aggregate_read ON shop.categories FOR SELECT TO eshop_catalog_popularity USING (true);
CREATE POLICY eshop_aggregate_read ON shop.product_details FOR SELECT TO eshop_catalog_popularity USING (NOT is_demo);
CREATE POLICY eshop_aggregate_read ON shop.local_orders FOR SELECT TO eshop_catalog_popularity USING (catalog_verified_paid_at IS NOT NULL AND status<>'cancelled');
CREATE POLICY eshop_aggregate_read ON shop.local_order_lines FOR SELECT TO eshop_catalog_popularity USING
 (EXISTS (SELECT 1 FROM shop.local_orders o WHERE o.id=local_order_lines.order_id));
CREATE POLICY eshop_aggregate_maintain ON shop.catalog_category_view_days TO eshop_catalog_popularity USING (true) WITH CHECK (true);
CREATE POLICY eshop_aggregate_maintain ON shop.catalog_category_view_seen TO eshop_catalog_popularity USING (true) WITH CHECK (true);
CREATE POLICY eshop_aggregate_maintain ON shop.catalog_category_view_maintenance TO eshop_catalog_popularity USING (true) WITH CHECK (true);

CREATE FUNCTION shop.record_catalog_category_view(category_id text, browser_key text) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE
 today date := (statement_timestamp() AT TIME ZONE 'UTC')::date;
BEGIN
 IF category_id IS NULL OR category_id !~ '^[a-z0-9][a-z0-9_-]{0,159}$' OR
    browser_key IS NULL OR browser_key !~ '^[0-9a-f]{64}$' THEN RETURN; END IF;
 IF NOT EXISTS (SELECT 1 FROM shop.categories c WHERE c.id=category_id AND c.parent_id IS NULL AND c.enabled) THEN RETURN; END IF;

 -- Serialize first observations for one visitor so a burst cannot overrun the cap.
 PERFORM pg_advisory_xact_lock(417912,hashtext(browser_key));
 IF EXISTS (SELECT 1 FROM shop.catalog_category_view_maintenance WHERE singleton AND ran_on<today)
    AND pg_try_advisory_xact_lock(417912,0) THEN
  UPDATE shop.catalog_category_view_maintenance SET ran_on=today WHERE singleton AND ran_on<today;
  IF FOUND THEN
   DELETE FROM shop.catalog_category_view_seen WHERE day<today-1;
   DELETE FROM shop.catalog_category_view_days WHERE day<today-29;
  END IF;
 END IF;
 IF (SELECT count(*) FROM shop.catalog_category_view_seen s WHERE s.day=today AND s.visitor_key=browser_key)>=40 THEN RETURN; END IF;
 INSERT INTO shop.catalog_category_view_seen(day,visitor_key,root_id) VALUES(today,browser_key,category_id)
 ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RETURN; END IF;
 INSERT INTO shop.catalog_category_view_days(day,root_id,visits) VALUES(today,category_id,1)
 ON CONFLICT(day,root_id) DO UPDATE SET visits=shop.catalog_category_view_days.visits+1;
END $$;

CREATE FUNCTION shop.catalog_category_popularity() RETURNS TABLE(root_id text,popularity bigint)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 WITH bounds AS (
  SELECT (statement_timestamp() AT TIME ZONE 'UTC')::date AS today
 ), viewed AS (
  SELECT v.root_id,sum(v.visits) AS n FROM shop.catalog_category_view_days v,bounds b
  WHERE v.day BETWEEN b.today-29 AND b.today GROUP BY v.root_id
 ), bought AS (
  SELECT d.root_id,sum(l.quantity) AS n
   FROM shop.local_orders o JOIN shop.local_order_lines l ON o.id=l.order_id
   JOIN shop.product_details d ON d.product_id=l.product_id
   CROSS JOIN bounds b
   WHERE o.status<>'cancelled' AND NOT d.is_demo
    AND o.catalog_verified_paid_at>=((b.today-29)::timestamp AT TIME ZONE 'UTC')
    AND o.catalog_verified_paid_at<=statement_timestamp()
   GROUP BY d.root_id
 )
 SELECT c.id,least(9007199254740991,coalesce(v.n,0)+5::numeric*coalesce(p.n,0))::bigint
 FROM shop.categories c LEFT JOIN viewed v ON v.root_id=c.id LEFT JOIN bought p ON p.root_id=c.id
 WHERE c.parent_id IS NULL AND c.enabled
$$;
ALTER FUNCTION shop.record_catalog_category_view(text,text) OWNER TO eshop_catalog_popularity;
ALTER FUNCTION shop.catalog_category_popularity() OWNER TO eshop_catalog_popularity;
REVOKE ALL ON FUNCTION shop.record_catalog_category_view(text,text),shop.catalog_category_popularity() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.record_catalog_category_view(text,text),shop.catalog_category_popularity() TO eshop_public_app;
REVOKE CREATE ON SCHEMA shop FROM eshop_catalog_popularity;
REVOKE eshop_catalog_popularity FROM CURRENT_USER;
