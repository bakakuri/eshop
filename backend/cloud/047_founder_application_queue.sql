BEGIN;
CREATE TABLE shop.store_application_decisions (
  store_id uuid PRIMARY KEY REFERENCES shop.seller_stores(id) ON DELETE CASCADE,
  rejection_reason text NOT NULL CHECK (char_length(btrim(rejection_reason)) BETWEEN 1 AND 500)
);
ALTER TABLE shop.store_application_decisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.store_application_decisions FROM PUBLIC;
GRANT SELECT ON shop.store_application_decisions TO eshop_public_app;
GRANT SELECT, INSERT, UPDATE(rejection_reason) ON shop.store_application_decisions TO eshop_owner_runtime;
CREATE POLICY store_application_decision_owner ON shop.store_application_decisions FOR ALL TO eshop_owner_runtime
 USING (EXISTS (SELECT 1 FROM shop.local_users u WHERE u.id = NULLIF(current_setting('eshop.application_founder', true), '')::uuid AND u.is_founder AND u.role='admin' AND NOT u.blocked))
 WITH CHECK (EXISTS (SELECT 1 FROM shop.local_users u WHERE u.id = NULLIF(current_setting('eshop.application_founder', true), '')::uuid AND u.is_founder AND u.role='admin' AND NOT u.blocked));
CREATE POLICY store_application_decision_applicant ON shop.store_application_decisions FOR SELECT TO eshop_public_app
 USING (EXISTS (SELECT 1 FROM shop.seller_stores s WHERE s.id=store_id AND s.owner_id=NULLIF(current_setting('eshop.store_applicant', true), '')::uuid AND s.status='rejected'));

CREATE FUNCTION shop.founder_taxonomy_queue(p_actor uuid,p_status text,p_kind text,p_limit integer,p_offset integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, shop
AS $$
DECLARE result jsonb;
BEGIN
 IF NOT EXISTS (SELECT 1 FROM shop.local_users u WHERE u.id=p_actor AND u.is_founder AND u.role='admin' AND NOT u.blocked) THEN
  RAISE EXCEPTION 'founder_required' USING ERRCODE='42501';
 END IF;
 IF p_status IS NULL OR p_status NOT IN ('all','pending','approved','rejected') OR
    p_kind IS NULL OR p_kind NOT IN ('all','category','brand') OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50 OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 10000 THEN
  RAISE EXCEPTION 'invalid_taxonomy_filter' USING ERRCODE='22023';
 END IF;
 WITH matching AS MATERIALIZED (
  SELECT r.id,r.seller_id AS "sellerId",s.name AS "storeName",r.parent_id AS "parentId",r.segments,r.brand,r.note,r.status,
   r.category_id AS "categoryId",r.brand_id::text AS "brandId",r.review_note AS "reviewNote",r.created_at AS "createdAt",r.reviewed_at AS "reviewedAt"
   FROM shop.taxonomy_requests r JOIN shop.seller_stores s ON s.id=r.seller_id
   WHERE (p_status='all' OR r.status=p_status)
     AND (p_kind='all' OR (p_kind='category' AND cardinality(r.segments)>0) OR (p_kind='brand' AND r.brand<>''))
 ), selected AS (
  SELECT * FROM matching ORDER BY "createdAt" DESC,id LIMIT p_limit OFFSET p_offset
 )
 SELECT jsonb_build_object(
   'pending',(SELECT count(*)::int FROM shop.taxonomy_requests WHERE status='pending'),
   'total',(SELECT count(*)::int FROM matching),
   'requests',coalesce((SELECT jsonb_agg(to_jsonb(a) ORDER BY a."createdAt" DESC,a.id) FROM selected a),'[]'::jsonb)
 ) INTO result;
 RETURN result;
END
$$;
REVOKE ALL ON FUNCTION shop.founder_taxonomy_queue(uuid,text,text,integer,integer) FROM PUBLIC, eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.founder_taxonomy_queue(uuid,text,text,integer,integer) TO eshop_owner_runtime;
COMMIT;
