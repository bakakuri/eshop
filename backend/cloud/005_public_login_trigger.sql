-- Public logins do not have (and do not need) permissions on private analytics.
CREATE OR REPLACE FUNCTION shop.analytics_login() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF current_user = 'eshop_public_app' THEN RETURN NEW; END IF;
 PERFORM shop.record_analytics_activity(NEW.user_id,'login');
 RETURN NEW;
END $$;
