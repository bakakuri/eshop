BEGIN;
CREATE TABLE shop.admin_access_change_history (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 actor_id uuid NOT NULL,
 actor_role text NOT NULL,
 target_id uuid NOT NULL,
 before_state jsonb NOT NULL,
 after_state jsonb NOT NULL,
 changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX admin_access_change_time ON shop.admin_access_change_history(changed_at DESC,id DESC);
CREATE INDEX admin_catalog_change_time ON shop.admin_catalog_change_history(changed_at DESC,id DESC);
ALTER TABLE shop.admin_access_change_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.admin_access_change_history,shop.admin_access_change_history_id_seq FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
CREATE FUNCTION shop.capture_admin_access_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=nullif(current_setting('eshop.admin_history_actor',true),'')::uuid; who text;
BEGIN
 IF actor IS NULL OR (OLD.role,OLD.blocked,OLD.is_founder) IS NOT DISTINCT FROM (NEW.role,NEW.blocked,NEW.is_founder) THEN RETURN NULL; END IF;
 SELECT role INTO who FROM shop.local_users WHERE id=actor AND NOT blocked AND is_founder AND role='admin';
 IF NOT FOUND THEN RETURN NULL; END IF;
 INSERT INTO shop.admin_access_change_history(actor_id,actor_role,target_id,before_state,after_state)
 VALUES(actor,who,NEW.id,jsonb_build_object('role',OLD.role,'blocked',OLD.blocked,'founder',OLD.is_founder),
  jsonb_build_object('role',NEW.role,'blocked',NEW.blocked,'founder',NEW.is_founder));
 RETURN NULL;
END $$;
CREATE TRIGGER capture_admin_access_change AFTER UPDATE OF role,blocked,is_founder ON shop.local_users
 FOR EACH ROW EXECUTE FUNCTION shop.capture_admin_access_change();
CREATE TABLE shop.admin_seller_banner_change_history (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 actor_id uuid NOT NULL,
 actor_role text NOT NULL,
 target_id uuid NOT NULL,
 operation text NOT NULL CHECK(operation IN ('insert','update','delete')),
 before_state jsonb,
 after_state jsonb,
 changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX admin_seller_banner_change_time ON shop.admin_seller_banner_change_history(changed_at DESC,id DESC);
ALTER TABLE shop.admin_seller_banner_change_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.admin_seller_banner_change_history,shop.admin_seller_banner_change_history_id_seq FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
CREATE FUNCTION shop.capture_admin_seller_banner_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=nullif(current_setting('eshop.admin_history_actor',true),'')::uuid; who text; a jsonb; b jsonb;
BEGIN
 IF actor IS NULL THEN RETURN NULL; END IF;
 SELECT role INTO who FROM shop.local_users WHERE id=actor AND NOT blocked AND is_founder AND role='admin';
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF TG_OP<>'INSERT' THEN a:=(to_jsonb(OLD)-'updated_at'-'id')||'{"placement":"seller"}'::jsonb; END IF;
 IF TG_OP<>'DELETE' THEN b:=(to_jsonb(NEW)-'updated_at'-'id')||'{"placement":"seller"}'::jsonb; END IF;
 IF a IS NOT DISTINCT FROM b THEN RETURN NULL; END IF;
 INSERT INTO shop.admin_seller_banner_change_history(actor_id,actor_role,target_id,operation,before_state,after_state)
 VALUES(actor,who,coalesce(NEW.id,OLD.id),lower(TG_OP),a,b);
 RETURN NULL;
END $$;
CREATE TRIGGER capture_admin_seller_banner_change AFTER INSERT OR UPDATE OR DELETE ON shop.seller_offers
 FOR EACH ROW EXECUTE FUNCTION shop.capture_admin_seller_banner_change();
CREATE FUNCTION shop.founder_change_journal(p_actor uuid,p_kind text,p_before timestamptz,p_sequence text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE entries jsonb;
BEGIN
 IF NOT shop.storefront_founder(p_actor) OR p_kind IS NULL OR p_kind NOT IN ('all','price','category','product_category','banner','access') THEN RETURN NULL; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r."changedAt" DESC,r."cursorAt" DESC,r."entryKey" DESC),'[]'::jsonb)
 INTO entries FROM (
  SELECT e.key AS "entryKey",e.entity,e.target,e.operation,e.actor_role AS "actorRole",
   coalesce(u.display_name,'') AS "actorName",e.before_state AS "before", e.after_state AS "after",
   e.changed_at AS "changedAt",to_char(e.changed_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "cursorAt"
  FROM (
   SELECT 'c'||lpad(h.id::text,20,'0') AS key,h.entity,h.target,h.operation,h.actor_id,h.actor_role,h.before_state,h.after_state,h.changed_at
   FROM shop.admin_catalog_change_history h WHERE p_kind IN ('all',h.entity)
   UNION ALL
   SELECT 'a'||lpad(a.id::text,20,'0'),'access',a.target_id::text,'update',a.actor_id,a.actor_role,a.before_state,a.after_state,a.changed_at
   FROM shop.admin_access_change_history a WHERE p_kind IN ('all','access')
   UNION ALL
   SELECT 's'||lpad(b.id::text,20,'0'),'banner',b.target_id::text,b.operation,b.actor_id,b.actor_role,b.before_state,b.after_state,b.changed_at
   FROM shop.admin_seller_banner_change_history b WHERE p_kind IN ('all','banner')
  ) e LEFT JOIN shop.local_users u ON u.id=e.actor_id
  WHERE p_before IS NULL OR (e.changed_at,e.key)<(p_before,p_sequence)
  ORDER BY e.changed_at DESC,e.key DESC LIMIT 41
 ) r;
 RETURN jsonb_build_object('entries',CASE WHEN jsonb_array_length(entries)>40 THEN entries-40 ELSE entries END,
  'next',CASE WHEN jsonb_array_length(entries)>40 THEN jsonb_build_object('at',entries->39->>'cursorAt','key',entries->39->>'entryKey') END);
END $$;
REVOKE ALL ON FUNCTION shop.capture_admin_access_change(),shop.capture_admin_seller_banner_change(),shop.founder_change_journal(uuid,text,timestamptz,text) FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
GRANT EXECUTE ON FUNCTION shop.founder_change_journal(uuid,text,timestamptz,text) TO eshop_owner_runtime;
COMMIT;
