CREATE TABLE IF NOT EXISTS shop.admin_catalog_change_history (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 actor_id uuid NOT NULL, actor_role text NOT NULL,
 entity text NOT NULL CHECK(entity IN ('price','category','product_category','banner')),
 target text NOT NULL, operation text NOT NULL CHECK(operation IN ('insert','update','delete','rollback')),
 before_state jsonb, after_state jsonb, banner_version bigint,
 changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE shop.admin_catalog_change_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.admin_catalog_change_history,shop.admin_catalog_change_history_id_seq FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
ALTER TABLE shop.home_banners ADD COLUMN IF NOT EXISTS audit_version bigint NOT NULL DEFAULT 0;
CREATE OR REPLACE FUNCTION shop.admin_banner_bump_version() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF (to_jsonb(NEW)-'audit_version') IS DISTINCT FROM (to_jsonb(OLD)-'audit_version') THEN NEW.audit_version:=OLD.audit_version+1;
 ELSE NEW.audit_version:=OLD.audit_version; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION shop.admin_banner_bump_version() FROM PUBLIC;
DROP TRIGGER IF EXISTS admin_banner_bump_version ON shop.home_banners;
CREATE TRIGGER admin_banner_bump_version BEFORE UPDATE ON shop.home_banners FOR EACH ROW EXECUTE FUNCTION shop.admin_banner_bump_version();
CREATE OR REPLACE FUNCTION shop.admin_catalog_audit_fields(kind text, r jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT CASE kind
 WHEN 'price' THEN jsonb_build_object('price',r#>'{payload,price}','currency',r#>'{payload,currency}',
  'compareAt',CASE WHEN jsonb_typeof(r#>'{payload,oldPrice}')='number' THEN r#>'{payload,oldPrice}' END)
 WHEN 'category' THEN jsonb_build_object('title',r->'title','parentId',r->'parent_id','rootId',r->'root_id','enabled',r->'enabled','position',r->'position')
 WHEN 'product_category' THEN jsonb_build_object('categoryId',r->'category_id','rootId',r->'root_id')
 WHEN 'banner' THEN jsonb_build_object('title',r->'title','eyebrow',r->'eyebrow','description',r->'description','cta',r->'cta','badge',r->'badge',
  'enabled',r->'enabled','position',r->'position','theme',r->'theme','actionType',r->'action_type','startsAt',r->'starts_at','endsAt',r->'ends_at') END
$$;
REVOKE ALL ON FUNCTION shop.admin_catalog_audit_fields(text,jsonb) FROM PUBLIC;
CREATE OR REPLACE FUNCTION shop.record_admin_catalog_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=nullif(current_setting('eshop.admin_history_actor',true),'')::uuid; actor_role_value text; old_row jsonb; new_row jsonb;
 a jsonb; b jsonb; kind text:=TG_ARGV[0]; operation_name text:=lower(TG_OP);
BEGIN
 IF actor IS NULL THEN RETURN NULL; END IF;
 SELECT role INTO actor_role_value FROM shop.local_users WHERE id=actor AND NOT blocked AND role IN ('admin','catalog_manager');
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF TG_OP<>'INSERT' THEN old_row:=to_jsonb(OLD); a:=shop.admin_catalog_audit_fields(kind,old_row); END IF;
 IF TG_OP<>'DELETE' THEN new_row:=to_jsonb(NEW); b:=shop.admin_catalog_audit_fields(kind,new_row); END IF;
 IF a IS NOT DISTINCT FROM b AND (kind<>'banner' OR old_row->'audit_version' IS NOT DISTINCT FROM new_row->'audit_version') THEN RETURN NULL; END IF;
 IF kind='banner' AND TG_OP='UPDATE' AND current_setting('eshop.admin_history_rollback',true)='on' THEN operation_name:='rollback'; END IF;
 INSERT INTO shop.admin_catalog_change_history(actor_id,actor_role,entity,target,operation,before_state,after_state,banner_version)
 VALUES(actor,actor_role_value,kind,coalesce(new_row->>'id',old_row->>'id',new_row->>'product_id',old_row->>'product_id'),operation_name,a,b,(new_row->>'audit_version')::bigint);
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION shop.record_admin_catalog_change() FROM PUBLIC;
DROP TRIGGER IF EXISTS capture_admin_price_history ON shop.catalog_products;
CREATE TRIGGER capture_admin_price_history AFTER INSERT OR UPDATE OF payload ON shop.catalog_products FOR EACH ROW EXECUTE FUNCTION shop.record_admin_catalog_change('price');
DROP TRIGGER IF EXISTS capture_admin_category_history ON shop.categories;
CREATE TRIGGER capture_admin_category_history AFTER INSERT OR UPDATE OR DELETE ON shop.categories FOR EACH ROW EXECUTE FUNCTION shop.record_admin_catalog_change('category');
DROP TRIGGER IF EXISTS capture_admin_product_category_history ON shop.product_details;
CREATE TRIGGER capture_admin_product_category_history AFTER UPDATE OF category_id,root_id ON shop.product_details FOR EACH ROW EXECUTE FUNCTION shop.record_admin_catalog_change('product_category');
DROP TRIGGER IF EXISTS capture_admin_banner_history ON shop.home_banners;
CREATE TRIGGER capture_admin_banner_history AFTER INSERT OR UPDATE OR DELETE ON shop.home_banners FOR EACH ROW EXECUTE FUNCTION shop.record_admin_catalog_change('banner');
CREATE OR REPLACE FUNCTION shop.admin_banner_text_fields(r jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT jsonb_build_object('title',r->'title','eyebrow',r->'eyebrow','description',r->'description','cta',r->'cta','badge',r->'badge')
$$;
REVOKE ALL ON FUNCTION shop.admin_banner_text_fields(jsonb) FROM PUBLIC;
CREATE OR REPLACE FUNCTION shop.admin_catalog_history(p_actor uuid,p_before bigint DEFAULT NULL) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE events jsonb;
BEGIN
 IF NOT shop.storefront_founder(p_actor) THEN RETURN NULL; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(rowset) ORDER BY rowset.id::bigint DESC),'[]'::jsonb) INTO events FROM (
  SELECT h.id::text,h.actor_id::text AS "actorId",h.actor_role AS "actorRole",h.entity,h.target,h.operation,
   h.before_state AS "before",h.after_state AS "after",h.changed_at AS "changedAt",h.banner_version::text AS "bannerVersion",
   coalesce(h.entity='banner' AND h.operation IN ('update','rollback') AND b.audit_version=h.banner_version AND
    shop.admin_banner_text_fields(h.before_state) IS DISTINCT FROM shop.admin_banner_text_fields(h.after_state),false) AS "canRollback"
  FROM shop.admin_catalog_change_history h LEFT JOIN shop.home_banners b ON h.entity='banner' AND b.id::text=h.target
  WHERE p_before IS NULL OR h.id<p_before ORDER BY h.id DESC LIMIT 41
 ) rowset;
 RETURN jsonb_build_object('entries',CASE WHEN jsonb_array_length(events)>40 THEN events-40 ELSE events END,
  'nextBefore',CASE WHEN jsonb_array_length(events)>40 THEN events->39->>'id' END);
END $$;
REVOKE ALL ON FUNCTION shop.admin_catalog_history(uuid,bigint) FROM PUBLIC,eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.admin_catalog_history(uuid,bigint) TO eshop_owner_runtime;
CREATE OR REPLACE FUNCTION shop.admin_banner_text_rollback(p_actor uuid,p_history_id bigint,p_expected bigint) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE h shop.admin_catalog_change_history%ROWTYPE; b shop.home_banners%ROWTYPE; copy jsonb;
BEGIN
 PERFORM 1 FROM shop.local_users WHERE id=p_actor AND is_founder AND role='admin' AND NOT blocked FOR SHARE;
 IF NOT FOUND THEN RETURN 'forbidden'; END IF;
 SELECT * INTO h FROM shop.admin_catalog_change_history WHERE id=p_history_id AND entity='banner' AND operation IN ('update','rollback');
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 IF p_expected IS NULL OR h.banner_version IS DISTINCT FROM p_expected THEN RETURN 'stale'; END IF;
 SELECT * INTO b FROM shop.home_banners WHERE id=h.target::uuid FOR UPDATE;
 IF NOT FOUND OR b.audit_version<>p_expected THEN RETURN 'stale'; END IF;
 copy:=shop.admin_banner_text_fields(h.before_state);
 IF h.before_state IS NULL OR copy IS NOT DISTINCT FROM shop.admin_banner_text_fields(h.after_state) OR
  length(coalesce(copy->>'title','')) NOT BETWEEN 1 AND 110 OR length(coalesce(copy->>'cta','')) NOT BETWEEN 1 AND 32 OR
  length(coalesce(copy->>'eyebrow',''))>45 OR length(coalesce(copy->>'description',''))>180 OR length(coalesce(copy->>'badge',''))>18 OR
  EXISTS(SELECT 1 FROM jsonb_each_text(copy) WHERE value IS NULL OR value~'[[:cntrl:]]') THEN RETURN 'unsafe'; END IF;
 PERFORM set_config('eshop.admin_history_actor',p_actor::text,true),set_config('eshop.admin_history_rollback','on',true);
 UPDATE shop.home_banners SET title=copy->>'title',eyebrow=copy->>'eyebrow',description=copy->>'description',cta=copy->>'cta',badge=copy->>'badge' WHERE id=b.id;
 RETURN 'ok';
END $$;
REVOKE ALL ON FUNCTION shop.admin_banner_text_rollback(uuid,bigint,bigint) FROM PUBLIC,eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.admin_banner_text_rollback(uuid,bigint,bigint) TO eshop_owner_runtime;
CREATE OR REPLACE FUNCTION shop.admin_today(p_actor uuid) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT shop.storefront_founder(p_actor) THEN RETURN NULL; END IF;
 RETURN (WITH stalled AS MATERIALIZED (
  SELECT t.id,'chat'::text AS kind,t.milestone AS stage,t.milestone_at AS "lastProgressAt"
  FROM shop.purchase_chat_threads t LEFT JOIN shop.purchase_chat_commerce c ON c.thread_id=t.id
  WHERE t.founder_id=p_actor AND t.milestone IN ('paid','preparing','shipped') AND t.milestone_at<statement_timestamp()-interval '72 hours'
   AND (c.cancellation->>'status') IS DISTINCT FROM 'approved'
   AND NOT EXISTS(SELECT 1 FROM shop.purchase_chat_closures x WHERE x.thread_id=t.id)
  UNION ALL
  SELECT o.id,'order'::text AS kind,o.status AS stage,coalesce((SELECT max(e.created_at) FROM shop.local_order_events e WHERE e.order_id=o.id),o.created_at) AS "lastProgressAt"
  FROM shop.local_orders o WHERE o.status IN ('processing','prepared','shipped')
   AND coalesce((SELECT max(e.created_at) FROM shop.local_order_events e WHERE e.order_id=o.id),o.created_at)<statement_timestamp()-interval '72 hours'
 ) SELECT jsonb_build_object('stallHours',72,
  'pendingApplications',(SELECT count(*)::int FROM shop.seller_stores WHERE status='pending'),
  'pendingReports',(SELECT count(*)::int FROM shop.storefront_listing_report WHERE status='pending'),
  'stalledCount',(SELECT count(*)::int FROM stalled),
  'stalled',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r."lastProgressAt",r.id) FROM (
   SELECT * FROM stalled ORDER BY "lastProgressAt",id LIMIT 20
  ) r),'[]'::jsonb)));
END $$;
REVOKE ALL ON FUNCTION shop.admin_today(uuid) FROM PUBLIC,eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.admin_today(uuid) TO eshop_owner_runtime;
CREATE INDEX IF NOT EXISTS admin_today_order_last_status ON shop.local_order_events(order_id,created_at DESC);
CREATE INDEX IF NOT EXISTS admin_today_chat_stalled ON shop.purchase_chat_threads(founder_id,milestone_at,id) WHERE milestone IN ('paid','preparing','shipped');
