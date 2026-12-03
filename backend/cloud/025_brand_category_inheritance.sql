-- Existing rows are direct selections. Expose active ancestry to the shopfront;
-- leaf inheritance is resolved by the catalog query, without copying memberships.
DROP POLICY IF EXISTS category_brands_public_read ON shop.category_brands;
CREATE POLICY category_brands_public_read ON shop.category_brands FOR SELECT TO eshop_public_app USING (
 EXISTS(SELECT 1 FROM shop.brands b WHERE b.id=brand_id AND b.enabled)
 AND EXISTS(WITH RECURSIVE a AS (
   SELECT id,parent_id,enabled FROM shop.categories WHERE id=category_id
   UNION SELECT c.id,c.parent_id,c.enabled FROM shop.categories c JOIN a ON c.id=a.parent_id
 ) SELECT 1 FROM a WHERE parent_id IS NULL AND NOT EXISTS(SELECT 1 FROM a WHERE NOT enabled))
);
