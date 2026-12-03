-- Additive hosted change. Deploy before enabling the scoped approved-seller workflow.
-- This column distinguishes seller-uploaded images from existing platform media.
ALTER TABLE shop.local_media ADD COLUMN seller_store_id uuid REFERENCES shop.seller_stores(id);
CREATE INDEX local_media_seller_store ON shop.local_media(seller_store_id,created_at DESC) WHERE seller_store_id IS NOT NULL;
-- Existing ACLs and RLS remain unchanged: only the restricted owner runtime writes.

-- Match the HTTP media boundary at the DB layer; no draft bytes can be read by the
-- public role. The invoker queries only existing public-catalog tables under RLS.
CREATE FUNCTION shop.public_media_asset_allowed(media_hash text,store_id uuid,is_archived boolean)
 RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$
 SELECT NOT is_archived AND (store_id IS NULL OR EXISTS(
  SELECT 1 FROM shop.product_details d JOIN shop.catalog_products p ON p.id=d.product_id JOIN shop.seller_stores s ON s.id=d.seller_id
  WHERE d.seller_id=store_id AND s.status='approved' AND p.status='active' AND NOT d.is_demo AND p.payload->'demo' IS DISTINCT FROM 'true'::jsonb
  AND EXISTS (WITH RECURSIVE ancestry AS (
    SELECT id,parent_id,enabled FROM shop.categories WHERE id=d.category_id
    UNION SELECT c.id,c.parent_id,c.enabled FROM shop.categories c JOIN ancestry a ON c.id=a.parent_id
  ) SELECT 1 FROM ancestry WHERE parent_id IS NULL AND NOT EXISTS (SELECT 1 FROM ancestry WHERE NOT enabled))
  AND (p.payload->>'image'='media/'||media_hash||'.png' OR p.payload->'images' ? ('media/'||media_hash||'.png')
    OR EXISTS(SELECT 1 FROM shop.variants v WHERE v.product_id=p.id AND v.enabled AND ('media/'||media_hash||'.png')=ANY(v.image_paths))
    OR EXISTS(SELECT 1 FROM shop.option_values ov WHERE ov.product_id=p.id AND ('media/'||media_hash||'.png')=ANY(ov.image_paths)))))
$$;
REVOKE ALL ON FUNCTION shop.public_media_asset_allowed(text,uuid,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.public_media_asset_allowed(text,uuid,boolean) TO eshop_public_app;
DROP POLICY IF EXISTS eshop_public_runtime ON shop.local_media;
CREATE POLICY eshop_public_media_assets ON shop.local_media FOR SELECT TO eshop_public_app
 USING (shop.public_media_asset_allowed(hash,seller_store_id,archived));
