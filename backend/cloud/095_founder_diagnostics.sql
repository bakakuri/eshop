BEGIN;
CREATE TABLE shop.safe_failure_events (
 code text PRIMARY KEY CHECK(code ~ '^[A-F0-9]{12}$'),
 area text NOT NULL CHECK(area IN ('upload','order')),
 classification text NOT NULL CHECK(classification IN ('stale','service','limited','conflict')),
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX safe_failure_events_time ON shop.safe_failure_events(occurred_at);
ALTER TABLE shop.safe_failure_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.safe_failure_events FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
CREATE FUNCTION shop.insert_safe_failure(p_code text,p_area text,p_class text) RETURNS boolean
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT pg_try_advisory_xact_lock(810095) THEN RETURN false; END IF;
 DELETE FROM shop.safe_failure_events WHERE code IN
   (SELECT code FROM shop.safe_failure_events WHERE occurred_at<now()-interval '30 days' ORDER BY occurred_at LIMIT 100);
 IF (SELECT count(*) FROM (SELECT 1 FROM shop.safe_failure_events WHERE occurred_at>now()-interval '1 minute' LIMIT 120) c)>=120
   OR (SELECT count(*) FROM (SELECT 1 FROM shop.safe_failure_events LIMIT 40000) c)>=40000 THEN RETURN false; END IF;
 INSERT INTO shop.safe_failure_events(code,area,classification) VALUES(p_code,p_area,p_class) ON CONFLICT DO NOTHING;
 RETURN FOUND;
END $$;
CREATE FUNCTION shop.founder_safe_failure_report(p_actor uuid,p_code text) RETURNS jsonb
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT CASE WHEN shop.storefront_founder(p_actor) THEN CASE WHEN p_code IS NULL THEN
  jsonb_build_object('trends',(SELECT coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) FROM
   (SELECT to_char(date_trunc('day',occurred_at AT TIME ZONE 'UTC'),'YYYY-MM-DD') AS day,area,classification,count(*)::int
    FROM shop.safe_failure_events WHERE occurred_at>=now()-interval '14 days'
    GROUP BY 1,2,3 ORDER BY 1 DESC,2,3) r))
 ELSE jsonb_build_object('event',(SELECT jsonb_build_object('area',area,'classification',classification,'day',to_char(occurred_at AT TIME ZONE 'UTC','YYYY-MM-DD')) FROM shop.safe_failure_events WHERE code=p_code AND occurred_at>=now()-interval '30 days'))
 END END;
$$;
REVOKE ALL ON FUNCTION shop.insert_safe_failure(text,text,text),shop.founder_safe_failure_report(uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.insert_safe_failure(text,text,text) TO eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.founder_safe_failure_report(uuid,text) TO eshop_owner_runtime;
COMMIT;
