BEGIN;
CREATE TABLE shop.founder_collections(
 slug text PRIMARY KEY CHECK(slug ~ '^[a-z0-9][a-z0-9-]{2,63}$'),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 100),
 description text NOT NULL DEFAULT '' CHECK(length(description)<=500),
 currency text CHECK(currency IN ('GEL','GBP','EUR','USD')),
 max_minor integer CHECK(max_minor BETWEEN 0 AND 100000000),
 enabled boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 CHECK((max_minor IS NULL)=(currency IS NULL))
);
CREATE TABLE shop.founder_collection_items(
 collection text NOT NULL REFERENCES shop.founder_collections(slug) ON DELETE CASCADE,
 product_id text NOT NULL REFERENCES shop.catalog_products(id) ON DELETE CASCADE,
 position integer NOT NULL CHECK(position BETWEEN 1 AND 32),
 PRIMARY KEY(collection,product_id),UNIQUE(collection,position)
);
ALTER TABLE shop.founder_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.founder_collection_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.founder_collections,shop.founder_collection_items FROM PUBLIC,eshop_public_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON shop.founder_collections,shop.founder_collection_items TO eshop_owner_runtime;
CREATE POLICY founder_collections_owner ON shop.founder_collections TO eshop_owner_runtime USING (true) WITH CHECK(true);
CREATE POLICY founder_collection_items_owner ON shop.founder_collection_items TO eshop_owner_runtime USING (true) WITH CHECK(true);

CREATE FUNCTION shop.market_real_public_listing(p_product text) RETURNS boolean
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$
 SELECT shop.storefront_public_product(p_product) AND EXISTS (
  SELECT 1 FROM shop.catalog_products p JOIN shop.product_details d ON d.product_id=p.id
  JOIN shop.seller_stores s ON s.id=d.seller_id JOIN shop.local_users u ON u.id=s.owner_id
  WHERE p.id=p_product AND NOT u.blocked AND NOT (p.payload?'testBatch')
    AND length(btrim(coalesce(p.payload->>'title',p.payload->>'name','')))>0
    AND p.payload->>'currency' IN ('GEL','GBP','EUR','USD')
    AND CASE WHEN jsonb_typeof(p.payload->'price')='number' THEN (p.payload->>'price')::numeric BETWEEN 0 AND 1000000 ELSE false END
 )
$$;
REVOKE ALL ON FUNCTION shop.market_real_public_listing(text) FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
GRANT EXECUTE ON FUNCTION shop.market_real_public_listing(text),shop.storefront_public_product(text) TO eshop_owner_runtime;

CREATE FUNCTION shop.public_founder_collection(p_slug text) RETURNS jsonb
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT to_jsonb(x) FROM (
 SELECT c.slug,c.title,c.description,c.currency,c.max_minor AS "maxMinor",
 coalesce((
  SELECT jsonb_agg(product ORDER BY position) FROM (
    SELECT i.position,jsonb_build_object('id',p.id,
      'title',left(coalesce(p.payload->>'title',p.payload->>'name'),160),
      'image',CASE WHEN p.payload->>'image' ~ '^([a-zA-Z0-9_-]+/)*[a-zA-Z0-9_-]+[.]png$' THEN p.payload->>'image' END,
      'currency',p.payload->>'currency','price',(p.payload->>'price')::numeric) product
    FROM shop.founder_collection_items i JOIN shop.catalog_products p ON p.id=i.product_id
    WHERE i.collection=c.slug AND shop.market_real_public_listing(p.id)
      AND (c.currency IS NULL OR (p.payload->>'currency'=c.currency AND
       CASE WHEN jsonb_typeof(p.payload->'price')='number' THEN (p.payload->>'price')::numeric*100<=c.max_minor ELSE false END))
  ) scoped
 ),'[]'::jsonb) AS products
 FROM shop.founder_collections c WHERE c.slug=p_slug AND c.enabled
 ) x
$$;
REVOKE ALL ON FUNCTION shop.public_founder_collection(text) FROM PUBLIC,eshop_owner_runtime;
GRANT EXECUTE ON FUNCTION shop.public_founder_collection(text) TO eshop_public_app;
COMMIT;
