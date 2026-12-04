BEGIN;
CREATE TABLE shop.seller_live_revisions (
 product_id text PRIMARY KEY REFERENCES shop.catalog_products(id) ON DELETE CASCADE,
 seller_store_id uuid NOT NULL REFERENCES shop.seller_stores(id) ON DELETE CASCADE,
 owner_id uuid NOT NULL REFERENCES shop.local_users(id) ON DELETE CASCADE,
 revision uuid NOT NULL,
 base_hash text NOT NULL CHECK(base_hash ~ '^[a-f0-9]{64}$'),
 description text NOT NULL CHECK(length(description)<=2000),
 images text[] NOT NULL CHECK(cardinality(images) BETWEEN 1 AND 5),
 updated_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE INDEX seller_live_revisions_owner ON shop.seller_live_revisions(owner_id,seller_store_id,product_id);
ALTER TABLE shop.seller_live_revisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.seller_live_revisions FROM PUBLIC,eshop_public_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON shop.seller_live_revisions TO eshop_owner_runtime;
CREATE POLICY seller_live_revision_owner ON shop.seller_live_revisions TO eshop_owner_runtime
 USING(owner_id::text=current_setting('eshop.live_revision_actor',true)
  AND seller_store_id::text=current_setting('eshop.live_revision_store',true))
 WITH CHECK(owner_id::text=current_setting('eshop.live_revision_actor',true)
  AND seller_store_id::text=current_setting('eshop.live_revision_store',true));
CREATE OR REPLACE FUNCTION shop.founder_private_media_references(p_actor uuid)
 RETURNS TABLE(hash text,kind text,ref_count bigint)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM shop.local_users u WHERE u.id=p_actor AND u.is_founder AND u.role='admin' AND NOT u.blocked) THEN
  RAISE EXCEPTION 'founder_required' USING ERRCODE='42501';
 END IF;
 RETURN QUERY
  SELECT x.hash,x.kind,count(*) FROM (
   SELECT DISTINCT d.seller_id::text ref, r.a[1] hash, 'draft'::text kind
   FROM shop.seller_editor_drafts d CROSS JOIN LATERAL regexp_matches(d.payload::text,'media/([a-f0-9]{64})[.]png','g') r(a)
   UNION ALL
   SELECT DISTINCT d.product_id, substring(i.path FROM '^media/([a-f0-9]{64})[.]png$'), 'draft'::text
   FROM shop.seller_live_revisions d CROSS JOIN LATERAL unnest(d.images) i(path)
   WHERE i.path ~ '^media/[a-f0-9]{64}[.]png$'
   UNION ALL
   SELECT DISTINCT t.id::text, r.a[1], 'chat'::text
   FROM shop.purchase_chat_threads t CROSS JOIN LATERAL regexp_matches(t.snapshot::text,'media/([a-f0-9]{64})[.]png','g') r(a)
   UNION ALL
   SELECT DISTINCT l.order_id::text, substring(l.image FROM 'media/([a-f0-9]{64})[.]png'), 'order'::text
   FROM shop.local_order_lines l WHERE l.image ~ 'media/[a-f0-9]{64}[.]png'
  ) x GROUP BY x.hash,x.kind;
END $$;
REVOKE ALL ON FUNCTION shop.founder_private_media_references(uuid) FROM PUBLIC,eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.founder_private_media_references(uuid) TO eshop_owner_runtime;
COMMIT;
