BEGIN;
CREATE TABLE shop.seo_category_aliases(alias text PRIMARY KEY, category_id text NOT NULL REFERENCES shop.categories(id) ON DELETE CASCADE);
CREATE TABLE shop.seo_archived_products(product_id text PRIMARY KEY,category_id text NOT NULL);
ALTER TABLE shop.seo_category_aliases ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.seo_archived_products ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.seo_category_aliases,shop.seo_archived_products FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
CREATE FUNCTION shop.capture_seo_category_alias() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE candidate text;
BEGIN
 IF OLD.title IS DISTINCT FROM NEW.title AND OLD.enabled AND EXISTS(
  WITH RECURSIVE visible AS (
   SELECT id FROM shop.categories WHERE enabled AND parent_id IS NULL UNION
   SELECT c.id FROM shop.categories c JOIN visible v ON v.id=c.parent_id WHERE c.enabled
  ) SELECT 1 FROM visible WHERE id=NEW.id
 ) THEN
  candidate:=trim(both '-' from regexp_replace(lower(OLD.title),'[^a-z0-9]+','-','g'));
  IF candidate ~ '^[a-z0-9][a-z0-9-]{0,159}$' AND candidate<>NEW.id AND NOT EXISTS(SELECT 1 FROM shop.categories WHERE id=candidate) THEN
   INSERT INTO shop.seo_category_aliases VALUES(candidate,NEW.id) ON CONFLICT DO NOTHING;
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER capture_seo_category_alias AFTER UPDATE OF title ON shop.categories FOR EACH ROW EXECUTE FUNCTION shop.capture_seo_category_alias();
CREATE FUNCTION shop.capture_seo_archive() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cid text;
BEGIN
 IF NEW.status<>'active' AND OLD.status='active' AND OLD.id ~ '^[a-z0-9][a-z0-9_-]{0,159}$' AND
  OLD.payload->'demo' IS DISTINCT FROM 'true'::jsonb AND NOT(OLD.payload ? 'testBatch') AND lower(btrim(OLD.title)) !~ '^\[(სატესტო|test|demo)\]' THEN
  WITH RECURSIVE visible AS (
    SELECT id FROM shop.categories WHERE enabled AND parent_id IS NULL UNION
    SELECT c.id FROM shop.categories c JOIN visible v ON v.id=c.parent_id WHERE c.enabled
  )
  SELECT d.category_id INTO cid FROM shop.product_details d JOIN visible v ON v.id=d.category_id
   JOIN shop.product_inventory i ON i.product_id=d.product_id LEFT JOIN shop.seller_stores s ON s.id=d.seller_id
   WHERE d.product_id=OLD.id AND NOT d.is_demo AND (d.seller_id IS NULL OR s.status='approved');
  IF cid IS NOT NULL THEN INSERT INTO shop.seo_archived_products VALUES(OLD.id,cid) ON CONFLICT(product_id) DO UPDATE SET category_id=EXCLUDED.category_id; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER capture_seo_archive AFTER UPDATE ON shop.catalog_products FOR EACH ROW EXECUTE FUNCTION shop.capture_seo_archive();
CREATE FUNCTION shop.public_seo_history(p_type text,p_id text) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 WITH RECURSIVE visible AS (
  SELECT id FROM shop.categories WHERE enabled AND parent_id IS NULL AND id ~ '^[a-z0-9][a-z0-9_-]{0,159}$' UNION
  SELECT c.id FROM shop.categories c JOIN visible v ON v.id=c.parent_id WHERE c.enabled AND c.id ~ '^[a-z0-9][a-z0-9_-]{0,159}$'
 )
 SELECT a.category_id FROM shop.seo_category_aliases a JOIN visible v ON v.id=a.category_id WHERE p_type='category' AND a.alias=p_id
 UNION ALL
 SELECT a.category_id FROM shop.seo_archived_products a JOIN visible v ON v.id=a.category_id
 JOIN shop.catalog_products p ON p.id=a.product_id AND p.status='archived'
 JOIN shop.product_details d ON d.product_id=a.product_id AND d.category_id=a.category_id AND NOT d.is_demo
 LEFT JOIN shop.seller_stores s ON s.id=d.seller_id
 WHERE p_type='product' AND a.product_id=p_id AND (d.seller_id IS NULL OR s.status='approved');
$$;
REVOKE ALL ON FUNCTION shop.capture_seo_category_alias(),shop.capture_seo_archive(),shop.public_seo_history(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.public_seo_history(text,text) TO eshop_public_app;
COMMIT;
