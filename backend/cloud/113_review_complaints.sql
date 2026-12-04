BEGIN;

CREATE TABLE IF NOT EXISTS shop.storefront_review_complaints (
 id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
 review_id uuid NOT NULL REFERENCES shop.storefront_reviews(id) ON DELETE CASCADE,
 store_id uuid NOT NULL REFERENCES shop.seller_stores(id) ON DELETE CASCADE,
 scope text NOT NULL CHECK (scope IN ('rating','comment','both')),
 reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 8 AND 600),
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','upheld','dismissed')),
 resolution text CHECK (resolution IS NULL OR char_length(btrim(resolution)) BETWEEN 8 AND 600),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 resolved_at timestamptz,
 UNIQUE(review_id,store_id),
 CHECK ((status='pending')=(resolution IS NULL AND resolved_at IS NULL)),
 CHECK ((resolution IS NULL)=(resolved_at IS NULL))
);
CREATE INDEX IF NOT EXISTS storefront_review_complaints_queue
 ON shop.storefront_review_complaints(created_at,id) WHERE status='pending';
CREATE INDEX IF NOT EXISTS storefront_review_complaints_store
 ON shop.storefront_review_complaints(store_id,created_at DESC,id);
ALTER TABLE shop.storefront_review_complaints ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.storefront_review_complaints FROM PUBLIC,eshop_public_app,eshop_owner_runtime;

CREATE OR REPLACE FUNCTION shop.review_complaints(product text, review uuid, action text, scope text, reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE
 actor uuid := shop.storefront_actor();
 seller uuid;
 item shop.storefront_review_complaints%ROWTYPE;
 status_after text;
 clean_reason text := pg_catalog.btrim(reason);
BEGIN
 IF action IS NULL OR action NOT IN ('store','submit','queue','uphold','dismiss') THEN
  RETURN jsonb_build_object('error','invalid');
 END IF;

 IF action IN ('queue','uphold','dismiss') THEN
  IF NOT shop.storefront_founder(actor) THEN RETURN jsonb_build_object('error','founder_required'); END IF;
  IF action='queue' THEN
   RETURN jsonb_build_object('complaints',coalesce((
    SELECT jsonb_agg(z) FROM (
     SELECT c.id,c.review_id AS "reviewId",r.product_id AS "productId",
      left(coalesce(p.payload->>'title',p.payload->>'name',r.product_id),160) AS title,
      left(s.name,120) AS "storeName",r.rating,r.body AS "text",c.scope,c.reason,c.status,c.resolution,
      c.created_at AS "createdAt",c.resolved_at AS "resolvedAt",
      (c.status='pending' AND r.buyer_id<>actor) AS "canResolve"
     FROM shop.storefront_review_complaints c
     JOIN shop.storefront_reviews r ON r.id=c.review_id
     JOIN shop.catalog_products p ON p.id=r.product_id
     JOIN shop.seller_stores s ON s.id=c.store_id
     ORDER BY (c.status='pending') DESC,
      CASE WHEN c.status='pending' THEN c.created_at END,
      CASE WHEN c.status<>'pending' THEN c.resolved_at END DESC,c.id
     LIMIT 60
    ) z
   ),'[]'::jsonb));
  END IF;

  IF review IS NULL OR clean_reason IS NULL OR char_length(clean_reason) NOT BETWEEN 8 AND 600 THEN
   RETURN jsonb_build_object('error','invalid');
  END IF;
  SELECT c.* INTO item
  FROM shop.storefront_review_complaints c JOIN shop.storefront_reviews r ON r.id=c.review_id
  WHERE c.id=review AND c.status='pending' AND r.buyer_id<>actor FOR UPDATE OF c;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','complaint_unavailable'); END IF;

  status_after := CASE action WHEN 'uphold' THEN 'upheld' ELSE 'dismissed' END;
  IF action='uphold' THEN
   -- Keep the evidence for adjudication, but remove rating, text and photos as one review
   -- from the storefront. Existing review visibility checks honor the rejected status.
   UPDATE shop.storefront_reviews r SET status='rejected',moderated_at=statement_timestamp()
   WHERE r.id=item.review_id AND r.status='approved' AND r.buyer_id<>actor;
  END IF;
  UPDATE shop.storefront_review_complaints c SET status=status_after,
   resolution=clean_reason,resolved_at=statement_timestamp() WHERE c.id=item.id;
  INSERT INTO shop.admin_audit(actor_id,action,target)
   VALUES(actor,'storefront.review_complaint.'||action,item.id::text);
  RETURN jsonb_build_object('ok',true,'status',status_after);
 END IF;

 IF product IS NULL OR NOT shop.storefront_public_product(product) THEN
  IF action='store' THEN RETURN jsonb_build_object('canReport',false,'complaints','[]'::jsonb); END IF;
  RETURN jsonb_build_object('error','review_unavailable');
 END IF;
 IF actor IS NULL OR NOT EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=actor AND NOT u.blocked) THEN
  IF action='store' THEN RETURN jsonb_build_object('canReport',false,'complaints','[]'::jsonb); END IF;
  RETURN jsonb_build_object('error','unauthorized');
 END IF;
 SELECT s.id INTO seller FROM shop.product_details d JOIN shop.seller_stores s ON d.seller_id=s.id
 WHERE d.product_id=product AND s.owner_id=actor AND s.status='approved' AND NOT d.is_demo;
 IF seller IS NULL THEN
  IF action='store' THEN RETURN jsonb_build_object('canReport',false,'complaints','[]'::jsonb); END IF;
  RETURN jsonb_build_object('error','seller_required');
 END IF;

 IF action='store' THEN
  RETURN jsonb_build_object(
   'canReport',true,
   'reviewIds',coalesce((SELECT jsonb_agg(z.id) FROM (
    SELECT r.id FROM shop.storefront_reviews r JOIN shop.purchase_chat_threads t ON t.id=r.thread_id
    WHERE r.product_id=product AND r.status='approved' AND r.buyer_id<>actor AND t.store_id=seller
    ORDER BY r.created_at DESC,r.id LIMIT 100
   ) z),'[]'::jsonb),
   'complaints',coalesce((SELECT jsonb_agg(z) FROM (
    SELECT c.id,c.review_id AS "reviewId",c.scope,c.status,c.resolution,c.created_at AS "createdAt"
    FROM shop.storefront_review_complaints c JOIN shop.storefront_reviews r ON r.id=c.review_id
    WHERE c.store_id=seller AND r.product_id=product ORDER BY c.created_at DESC,c.id LIMIT 100
   ) z),'[]'::jsonb));
 END IF;

 IF review IS NULL OR scope IS NULL OR scope NOT IN ('rating','comment','both') OR
    clean_reason IS NULL OR char_length(clean_reason) NOT BETWEEN 8 AND 600 THEN
  RETURN jsonb_build_object('error','invalid');
 END IF;
 PERFORM 1 FROM shop.storefront_reviews r JOIN shop.purchase_chat_threads t ON t.id=r.thread_id
 WHERE r.id=review AND r.product_id=product AND r.status='approved' AND r.buyer_id<>actor AND t.store_id=seller FOR UPDATE OF r;
 IF NOT FOUND THEN RETURN jsonb_build_object('error','review_unavailable'); END IF;

 INSERT INTO shop.storefront_review_complaints(review_id,store_id,scope,reason)
 VALUES(review,seller,scope,clean_reason) ON CONFLICT(review_id,store_id) DO NOTHING RETURNING * INTO item;
 IF NOT FOUND THEN RETURN jsonb_build_object('error','complaint_exists'); END IF;
 INSERT INTO shop.admin_audit(actor_id,action,target) VALUES(actor,'storefront.review_complaint.submit',item.id::text);
 RETURN jsonb_build_object('ok',true,'complaintId',item.id,'status','pending');
END;
$$;

REVOKE ALL ON FUNCTION shop.review_complaints(text,uuid,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.review_complaints(text,uuid,text,text,text) TO eshop_public_app;

COMMIT;
