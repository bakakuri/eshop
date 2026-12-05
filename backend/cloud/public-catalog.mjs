// SQL callers use alias p for shop.catalog_products.
export const publicCatalogProduct=` AND p.payload->'demo' IS DISTINCT FROM 'true'::jsonb
 AND p.payload->'catalogRetired' IS DISTINCT FROM 'true'::jsonb
 AND EXISTS (SELECT 1 FROM shop.product_details public_detail WHERE public_detail.product_id=p.id AND NOT public_detail.is_demo
 AND EXISTS (WITH RECURSIVE ancestry AS (
  SELECT id,parent_id,enabled FROM shop.categories WHERE id=public_detail.category_id
  UNION SELECT c.id,c.parent_id,c.enabled FROM shop.categories c JOIN ancestry a ON c.id=a.parent_id
 ) SELECT 1 FROM ancestry WHERE parent_id IS NULL AND NOT EXISTS (SELECT 1 FROM ancestry WHERE NOT enabled)))`;
