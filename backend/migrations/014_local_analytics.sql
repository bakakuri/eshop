
CREATE TABLE shop.analytics_activity (
 user_id uuid NOT NULL REFERENCES shop.local_users(id),
 kind text NOT NULL CHECK(kind IN ('login','quote')),
 day date NOT NULL,
 first_at timestamptz NOT NULL DEFAULT now(),
 last_at timestamptz NOT NULL DEFAULT now(),
 occurrences bigint NOT NULL DEFAULT 1 CHECK(occurrences>0),
 PRIMARY KEY(user_id,kind,day),
 CHECK(last_at>=first_at)
);
CREATE INDEX analytics_activity_day ON shop.analytics_activity(day,kind,user_id);
CREATE INDEX analytics_order_created ON shop.local_orders(created_at);
CREATE INDEX analytics_finance_created ON shop.test_financial_events(created_at);
CREATE FUNCTION shop.record_analytics_activity(actor uuid,event_kind text) RETURNS void LANGUAGE sql SET search_path='' AS $$
 INSERT INTO shop.analytics_activity(user_id,kind,day) VALUES(actor,event_kind,(now() AT TIME ZONE 'UTC')::date)
 ON CONFLICT(user_id,kind,day) DO UPDATE SET last_at=greatest(shop.analytics_activity.last_at,now()),first_at=least(shop.analytics_activity.first_at,now()),occurrences=shop.analytics_activity.occurrences+1;
$$;
CREATE FUNCTION shop.analytics_login() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN PERFORM shop.record_analytics_activity(NEW.user_id,'login'); RETURN NEW; END $$;
CREATE TRIGGER analytics_login AFTER INSERT ON shop.local_sessions FOR EACH ROW EXECUTE FUNCTION shop.analytics_login();
CREATE TABLE shop.analytics_metadata (id boolean PRIMARY KEY DEFAULT true CHECK(id),started_at timestamptz NOT NULL DEFAULT now());
INSERT INTO shop.analytics_metadata DEFAULT VALUES;
REVOKE ALL ON shop.analytics_activity,shop.analytics_metadata FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION shop.record_analytics_activity(uuid,text),shop.analytics_login() FROM PUBLIC;
