BEGIN;
CREATE TABLE shop.wishlist_collections (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES shop.local_users(id) ON DELETE CASCADE,
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 60),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE UNIQUE INDEX wishlist_unique_owner_name ON shop.wishlist_collections(owner_id,lower(name));
CREATE TABLE shop.wishlist_collection_items (
 collection_id uuid NOT NULL REFERENCES shop.wishlist_collections(id) ON DELETE CASCADE,
 product_id text NOT NULL REFERENCES shop.catalog_products(id) ON DELETE CASCADE,
 added_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 PRIMARY KEY(collection_id,product_id)
);
ALTER TABLE shop.wishlist_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.wishlist_collection_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.wishlist_collections,shop.wishlist_collection_items FROM PUBLIC,eshop_public_app;
CREATE FUNCTION shop.wishlist_collections_apply(p_action text,p_id uuid,p_name text,p_product text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE
 actor uuid := shop.storefront_actor();
BEGIN
 IF actor IS NULL OR NOT EXISTS(SELECT 1 FROM shop.local_users WHERE id=actor)
 THEN RETURN jsonb_build_object('error','unauthorized'); END IF;
 IF p_action NOT IN ('list','create','rename','delete','add','remove')
 THEN RETURN jsonb_build_object('error','invalid'); END IF;
 IF p_action<>'list' THEN
  PERFORM pg_advisory_xact_lock(hashtextextended('wishlists:'||actor::text,0));
 END IF;
 IF p_action IN ('rename','delete','add','remove') AND NOT EXISTS(
  SELECT 1 FROM shop.wishlist_collections WHERE id=p_id AND owner_id=actor
 ) THEN RETURN jsonb_build_object('error','not_found'); END IF;
 IF p_action IN ('create','rename') THEN
  IF p_name IS NULL OR char_length(btrim(p_name)) NOT BETWEEN 1 AND 60 OR p_name ~ '[[:cntrl:]]'
  THEN RETURN jsonb_build_object('error','invalid'); END IF;
  IF EXISTS(SELECT 1 FROM shop.wishlist_collections WHERE owner_id=actor AND lower(name)=lower(btrim(p_name)) AND id IS DISTINCT FROM p_id)
  THEN RETURN jsonb_build_object('error','duplicate'); END IF;
 END IF;
 IF p_action='create' THEN
  IF (SELECT count(*) FROM shop.wishlist_collections WHERE owner_id=actor)>=20
  THEN RETURN jsonb_build_object('error','limit'); END IF;
  INSERT INTO shop.wishlist_collections(owner_id,name) VALUES(actor,btrim(p_name));
 ELSIF p_action='rename' THEN
  UPDATE shop.wishlist_collections SET name=btrim(p_name) WHERE id=p_id AND owner_id=actor;
 ELSIF p_action='delete' THEN
  DELETE FROM shop.wishlist_collections WHERE id=p_id AND owner_id=actor;
 ELSIF p_action='add' THEN
  IF p_product IS NULL OR NOT shop.storefront_public_product(p_product)
  THEN RETURN jsonb_build_object('error','not_found'); END IF;
  IF NOT EXISTS(SELECT 1 FROM shop.wishlist_collection_items WHERE collection_id=p_id AND product_id=p_product) AND
    (SELECT count(*) FROM shop.wishlist_collection_items WHERE collection_id=p_id)>=150
  THEN RETURN jsonb_build_object('error','limit'); END IF;
  INSERT INTO shop.wishlist_collection_items(collection_id,product_id) VALUES(p_id,p_product) ON CONFLICT DO NOTHING;
 ELSIF p_action='remove' THEN
  DELETE FROM shop.wishlist_collection_items WHERE collection_id=p_id AND product_id=p_product;
 END IF;
 RETURN jsonb_build_object('collections',coalesce((
  SELECT jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'productIds',coalesce((
    SELECT jsonb_agg(i.product_id ORDER BY i.added_at DESC,i.product_id) FROM shop.wishlist_collection_items i
    WHERE i.collection_id=c.id AND shop.storefront_public_product(i.product_id)
   ),'[]'::jsonb)) ORDER BY c.created_at,c.id)
  FROM shop.wishlist_collections c WHERE c.owner_id=actor
 ),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION shop.wishlist_collections_apply(text,uuid,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.wishlist_collections_apply(text,uuid,text,text) TO eshop_public_app;
COMMIT;
