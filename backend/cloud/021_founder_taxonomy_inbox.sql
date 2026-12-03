-- Founder queue: require the founder checked by the HTTP session and avoid
-- relying on a connection-local setting for this read-only queue snapshot.
CREATE FUNCTION shop.founder_taxonomy_inbox(p_actor uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, shop
AS $$
DECLARE result jsonb;
BEGIN
 IF NOT EXISTS (SELECT 1 FROM shop.local_users u WHERE u.id=p_actor AND u.is_founder AND u.role='admin' AND NOT u.blocked) THEN
  RAISE EXCEPTION 'founder_required' USING ERRCODE='42501';
 END IF;
 WITH selected AS (
  SELECT r.id,r.seller_id AS "sellerId",s.name AS "storeName",r.parent_id AS "parentId",r.segments,r.brand,r.note,r.status,
   r.category_id AS "categoryId",r.brand_id::text AS "brandId",r.review_note AS "reviewNote",r.created_at AS "createdAt",r.reviewed_at AS "reviewedAt"
   FROM shop.taxonomy_requests r JOIN shop.seller_stores s ON s.id=r.seller_id
   ORDER BY (r.status='pending') DESC,r.created_at DESC,r.id LIMIT 100
 )
 SELECT jsonb_build_object(
   'pending',(SELECT count(*)::int FROM shop.taxonomy_requests WHERE status='pending'),
   'requests',coalesce((SELECT jsonb_agg(to_jsonb(a) ORDER BY (a.status='pending') DESC,a."createdAt" DESC,a.id) FROM selected a),'[]'::jsonb)
 ) INTO result;
 RETURN result;
END
$$;
REVOKE ALL ON FUNCTION shop.founder_taxonomy_inbox(uuid) FROM PUBLIC, eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.founder_taxonomy_inbox(uuid) TO eshop_owner_runtime;
