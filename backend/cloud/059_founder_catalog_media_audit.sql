BEGIN;
-- Count archive references without exposing drafts, customers' orders, or chat snapshots.
CREATE FUNCTION shop.founder_private_media_references(p_actor uuid)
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
