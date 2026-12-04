BEGIN;
CREATE TABLE shop.selective_catalog_history (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 kind text NOT NULL CHECK(kind IN ('product','category','banner','seller-banner')), target text NOT NULL,
 before_state jsonb NOT NULL, after_state jsonb NOT NULL, changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX selective_catalog_history_time ON shop.selective_catalog_history(changed_at DESC,id DESC);
ALTER TABLE shop.selective_catalog_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.selective_catalog_history FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
CREATE FUNCTION shop.selective_catalog_fields(k text,p jsonb) RETURNS jsonb
 LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT CASE k WHEN 'product' THEN jsonb_build_object('title',p->'title','name',p->'name','description',p->'description')
  WHEN 'category' THEN jsonb_build_object('title',p->'title')
  WHEN 'banner' THEN jsonb_build_object('title',p->'title','description',p->'description','eyebrow',p->'eyebrow','cta',p->'cta','badge',p->'badge')
  WHEN 'seller-banner' THEN jsonb_build_object('title',p->'title','description',p->'body','cta',p->'cta')
 END;
$$;
CREATE FUNCTION shop.capture_selective_catalog_history() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE k text:=TG_ARGV[0]; a jsonb; b jsonb;
BEGIN
 IF k='product' THEN a:=shop.selective_catalog_fields(k,OLD.payload); b:=shop.selective_catalog_fields(k,NEW.payload);
 ELSE a:=shop.selective_catalog_fields(k,to_jsonb(OLD)); b:=shop.selective_catalog_fields(k,to_jsonb(NEW)); END IF;
 IF a IS DISTINCT FROM b THEN INSERT INTO shop.selective_catalog_history(kind,target,before_state,after_state) VALUES(k,NEW.id::text,a,b); END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER selective_product_history AFTER UPDATE OF payload ON shop.catalog_products FOR EACH ROW EXECUTE FUNCTION shop.capture_selective_catalog_history('product');
CREATE TRIGGER selective_category_history AFTER UPDATE OF title ON shop.categories FOR EACH ROW EXECUTE FUNCTION shop.capture_selective_catalog_history('category');
CREATE TRIGGER selective_banner_history AFTER UPDATE ON shop.home_banners FOR EACH ROW EXECUTE FUNCTION shop.capture_selective_catalog_history('banner');
CREATE TRIGGER selective_seller_banner_history AFTER UPDATE ON shop.seller_offers FOR EACH ROW EXECUTE FUNCTION shop.capture_selective_catalog_history('seller-banner');
CREATE FUNCTION shop.founder_selective_rollback(p_actor uuid,p_entry bigint,p_expected jsonb) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE e shop.selective_catalog_history%ROWTYPE; current_state jsonb; b jsonb; before_status text; after_status text;
BEGIN
 IF NOT shop.storefront_founder(p_actor) THEN RETURN NULL; END IF;
 IF p_entry IS NULL THEN
  RETURN jsonb_build_object('items',(SELECT coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) FROM
   (SELECT id::text,kind,target,changed_at AS "changedAt" FROM shop.selective_catalog_history WHERE changed_at>=now()-interval '30 days' ORDER BY changed_at DESC,id DESC LIMIT 50) r));
 END IF;
 SELECT * INTO e FROM shop.selective_catalog_history WHERE id=p_entry AND changed_at>=now()-interval '30 days';
 IF NOT FOUND THEN RETURN '{"error":"stale"}'::jsonb; END IF;
 IF e.kind='product' THEN SELECT shop.selective_catalog_fields(e.kind,payload),status INTO current_state,before_status FROM shop.catalog_products WHERE id=e.target FOR UPDATE;
 ELSIF e.kind='category' THEN SELECT shop.selective_catalog_fields(e.kind,to_jsonb(c)) INTO current_state FROM shop.categories c WHERE id=e.target FOR UPDATE;
 ELSIF e.kind='banner' THEN SELECT shop.selective_catalog_fields(e.kind,to_jsonb(h)) INTO current_state FROM shop.home_banners h WHERE id=e.target::uuid FOR UPDATE;
 ELSE SELECT shop.selective_catalog_fields(e.kind,to_jsonb(h)) INTO current_state FROM shop.seller_offers h WHERE id=e.target::uuid FOR UPDATE; END IF;
 IF p_expected IS NULL THEN RETURN jsonb_build_object('id',p_entry::text,'kind',e.kind,'target',e.target,'current',current_state,'restore',e.before_state,'eligible',current_state IS NOT DISTINCT FROM e.after_state); END IF;
 IF current_state IS DISTINCT FROM e.after_state OR current_state IS DISTINCT FROM p_expected THEN RETURN '{"error":"stale"}'::jsonb; END IF;
 b:=e.before_state;
 PERFORM set_config('eshop.admin_history_actor',p_actor::text,true);
 IF e.kind='product' THEN UPDATE shop.catalog_products SET payload=(payload-'title'-'name'-'description')||jsonb_strip_nulls(b) WHERE id=e.target RETURNING status INTO after_status;
  IF after_status IS DISTINCT FROM before_status THEN RAISE EXCEPTION 'catalog rollback changes publication' USING ERRCODE='40001'; END IF;
 ELSIF e.kind='category' THEN UPDATE shop.categories SET title=b->>'title' WHERE id=e.target;
 ELSIF e.kind='banner' THEN UPDATE shop.home_banners SET title=b->>'title',description=b->>'description',eyebrow=b->>'eyebrow',cta=b->>'cta',badge=b->>'badge' WHERE id=e.target::uuid;
 ELSE UPDATE shop.seller_offers SET title=b->>'title',body=b->>'description',cta=b->>'cta' WHERE id=e.target::uuid; END IF;
 INSERT INTO shop.admin_audit(actor_id,action,target) VALUES (p_actor,e.kind||'.selective_rollback',e.target);
 RETURN '{"restored":true}'::jsonb;
END $$;
REVOKE ALL ON FUNCTION shop.selective_catalog_fields(text,jsonb),shop.capture_selective_catalog_history(),shop.founder_selective_rollback(uuid,bigint,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.founder_selective_rollback(uuid,bigint,jsonb) TO eshop_owner_runtime;
COMMIT;
