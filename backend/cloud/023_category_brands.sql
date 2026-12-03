CREATE TABLE IF NOT EXISTS shop.category_brands (
 category_id text NOT NULL REFERENCES shop.categories(id),
 brand_id bigint NOT NULL REFERENCES shop.brands(id),
 PRIMARY KEY(category_id,brand_id)
);
ALTER TABLE shop.category_brands ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.category_brands FROM PUBLIC;

CREATE INDEX IF NOT EXISTS category_brands_brand_idx ON shop.category_brands(brand_id);
-- The scoped owner runtime writes; delegated catalog staff are checked again by the API.
GRANT SELECT, INSERT ON shop.category_brands TO eshop_owner_runtime;
GRANT SELECT ON shop.category_brands TO eshop_app;
DROP POLICY IF EXISTS category_brands_app_read ON shop.category_brands;
CREATE POLICY category_brands_app_read ON shop.category_brands FOR SELECT TO eshop_app USING (true);
DROP POLICY IF EXISTS category_brands_owner_read ON shop.category_brands;
CREATE POLICY category_brands_owner_read ON shop.category_brands FOR SELECT TO eshop_owner_runtime USING (true);
DROP POLICY IF EXISTS category_brands_owner_insert ON shop.category_brands;
CREATE POLICY category_brands_owner_insert ON shop.category_brands FOR INSERT TO eshop_owner_runtime WITH CHECK (true);
GRANT SELECT(id,name,enabled) ON shop.brands TO eshop_public_app;
GRANT SELECT ON shop.category_brands TO eshop_public_app;
DROP POLICY IF EXISTS category_brands_public_brand ON shop.brands;
CREATE POLICY category_brands_public_brand ON shop.brands FOR SELECT TO eshop_public_app USING (enabled);
DROP POLICY IF EXISTS category_brands_public_read ON shop.category_brands;
CREATE POLICY category_brands_public_read ON shop.category_brands FOR SELECT TO eshop_public_app USING (
 EXISTS(SELECT 1 FROM shop.brands b WHERE b.id=brand_id AND b.enabled)
 AND NOT EXISTS(SELECT 1 FROM shop.categories child WHERE child.parent_id=category_id)
 AND EXISTS(WITH RECURSIVE a AS (
   SELECT id,parent_id,enabled FROM shop.categories WHERE id=category_id
   UNION SELECT c.id,c.parent_id,c.enabled FROM shop.categories c JOIN a ON c.id=a.parent_id
 ) SELECT 1 FROM a WHERE parent_id IS NULL AND NOT EXISTS(SELECT 1 FROM a WHERE NOT enabled))
);
