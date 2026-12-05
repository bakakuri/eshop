BEGIN;

-- Public reviews have exactly one verified delivery source. The local checkout
-- provenance stays private; the public feed still exposes only moderated content.
ALTER TABLE shop.storefront_reviews
 ALTER COLUMN thread_id DROP NOT NULL,
 ADD COLUMN local_order_id uuid REFERENCES shop.demo_commerce_orders(id) ON DELETE CASCADE,
 ADD CONSTRAINT storefront_review_one_source CHECK (num_nonnulls(thread_id,local_order_id)=1);

CREATE INDEX storefront_review_local_order_idx ON shop.storefront_reviews(local_order_id)
 WHERE local_order_id IS NOT NULL;
CREATE INDEX local_checkout_review_delivery_idx ON shop.demo_commerce_orders(buyer_id,updated_at DESC,id)
 WHERE fulfillment_status='delivered' AND quote->>'inventoryMode'='physical-v1';

CREATE FUNCTION shop.storefront_reviewable_product(p_product text) RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$
 SELECT shop.storefront_public_product(p_product) AND EXISTS (
  SELECT 1 FROM shop.catalog_products p WHERE p.id=p_product
   AND NOT (p.payload ? 'testBatch')
   AND p.payload->'catalogStarter' IS DISTINCT FROM 'true'::jsonb
   AND p.payload->'catalogRetired' IS DISTINCT FROM 'true'::jsonb
   AND pg_catalog.btrim(p.title) !~* '^\[(სატესტო|test|demo)\]'
 )
$$;

CREATE FUNCTION shop.storefront_local_order_delivery(p_product text,a uuid,target uuid DEFAULT NULL) RETURNS uuid
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$
 SELECT o.id FROM shop.demo_commerce_orders o
 JOIN shop.seller_stores s ON s.id=o.store_id AND s.owner_id<>o.buyer_id
 WHERE o.buyer_id=a AND (target IS NULL OR o.id=target)
   AND o.quote->>'inventoryMode'='physical-v1'
   AND o.fulfillment_status='delivered' AND o.payment_status IN ('paid','partially_refunded')
   AND o.quote->'items' @> pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('id',p_product))
   AND EXISTS(SELECT 1 FROM shop.local_checkout_stock st
    WHERE st.order_id=o.id AND st.product_id=p_product AND st.variant_id IS NULL AND st.state='consumed')
   AND EXISTS(SELECT 1 FROM shop.demo_commerce_events e
    WHERE e.order_id=o.id AND e.actor_role='buyer' AND e.kind IN ('receipt_confirmed','fulfillment_delivered'))
   AND NOT EXISTS(SELECT 1 FROM shop.demo_commerce_disputes d WHERE d.order_id=o.id AND d.status='open')
   AND NOT EXISTS(SELECT 1 FROM shop.demo_commerce_returns r
    WHERE r.order_id=o.id AND r.status='approved' AND r.line_items IS NULL)
   AND EXISTS (
    SELECT 1 FROM pg_catalog.jsonb_array_elements(o.quote->'items') WITH ORDINALITY AS item(v,n)
    WHERE item.v->>'id'=p_product
      AND (item.v->>'quantity')::int > coalesce((
        SELECT sum((returned.v->>'quantity')::int)
        FROM shop.demo_commerce_returns r
        CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(r.line_items) AS returned(v)
        WHERE r.order_id=o.id AND r.status='approved' AND (returned.v->>'line')::int=item.n-1
      ),0)
   )
 ORDER BY o.updated_at DESC,o.id LIMIT 1
$$;
REVOKE ALL ON FUNCTION shop.storefront_reviewable_product(text),shop.storefront_local_order_delivery(text,uuid,uuid)
 FROM PUBLIC,eshop_public_app,eshop_owner_runtime;

CREATE OR REPLACE FUNCTION shop.storefront_product_engagement(p_product text) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_actor(); answer jsonb;
BEGIN
 IF NOT shop.storefront_public_product(p_product) THEN RETURN NULL; END IF;
 SELECT jsonb_build_object(
   'total',(SELECT count(*) FROM shop.storefront_reviews r WHERE r.product_id=p_product AND r.status='approved'),
   'rating',(SELECT round(avg(r.rating),1) FROM shop.storefront_reviews r WHERE r.product_id=p_product AND r.status='approved'),
   'reviews',coalesce((SELECT jsonb_agg(row) FROM (
     SELECT r.id,r.rating,r.body AS text,r.photo IS NOT NULL AS "hasPhoto",r.created_at AS "createdAt"
     FROM shop.storefront_reviews r WHERE r.product_id=p_product AND r.status='approved' ORDER BY r.created_at DESC,r.id LIMIT 20
   ) row),'[]'::jsonb),
   'myReview',(SELECT r.status FROM shop.storefront_reviews r WHERE r.product_id=p_product AND r.buyer_id=a),
   'canReview',shop.storefront_reviewable_product(p_product)
     AND EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=a AND NOT u.blocked)
     AND (shop.storefront_delivery(p_product,a) IS NOT NULL OR shop.storefront_local_order_delivery(p_product,a) IS NOT NULL),
   'canSubscribe',shop.storefront_restockable(p_product) AND NOT shop.storefront_sellable(p_product),
   'subscription',(SELECT CASE WHEN s.notified_at IS NULL THEN 'waiting' ELSE 'notified' END FROM shop.storefront_restock s WHERE s.product_id=p_product AND s.account_id=a)
 ) INTO answer;
 RETURN answer;
END $$;

CREATE OR REPLACE FUNCTION shop.storefront_review_add(p_product text,p_rating smallint,p_text text,p_photo bytea) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_actor(); t uuid; local_delivery uuid;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=a AND NOT u.blocked) THEN RETURN 'unauthorized'; END IF;
 IF NOT shop.storefront_reviewable_product(p_product) THEN RETURN 'unavailable'; END IF;
 IF p_rating IS NULL OR p_rating NOT BETWEEN 1 AND 5 OR p_text IS NULL OR length(btrim(p_text)) NOT BETWEEN 1 AND 1000
 OR (p_photo IS NOT NULL AND (octet_length(p_photo) NOT BETWEEN 67 AND 268000 OR substring(p_photo FOR 8)<>decode('89504e470d0a1a0a','hex')))
 THEN RETURN 'invalid'; END IF;
 t:=shop.storefront_delivery(p_product,a);
 IF t IS NULL THEN
  local_delivery:=shop.storefront_local_order_delivery(p_product,a);
  IF local_delivery IS NULL THEN RETURN 'delivery_required'; END IF;
  PERFORM 1 FROM shop.demo_commerce_orders o WHERE o.id=local_delivery AND o.buyer_id=a FOR UPDATE;
  IF NOT FOUND OR shop.storefront_local_order_delivery(p_product,a,local_delivery) IS NULL THEN
   RETURN 'delivery_required';
  END IF;
 END IF;
 INSERT INTO shop.storefront_reviews(product_id,buyer_id,thread_id,local_order_id,rating,body,photo)
 VALUES(p_product,a,t,local_delivery,p_rating,btrim(p_text),p_photo) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RETURN 'review_exists'; END IF;
 RETURN 'ok';
END $$;

CREATE OR REPLACE FUNCTION shop.storefront_review_moderate(p_id uuid,p_decision text) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_actor(); review_row shop.storefront_reviews%ROWTYPE;
BEGIN
 IF NOT shop.storefront_founder(a) THEN RETURN 'founder_required'; END IF;
 IF p_decision NOT IN ('approve','reject') OR p_decision IS NULL THEN RETURN 'invalid'; END IF;
 IF p_decision='approve' THEN
  SELECT r.* INTO review_row FROM shop.storefront_reviews r WHERE r.id=p_id AND r.status='pending' AND r.buyer_id<>a;
  IF NOT FOUND OR NOT shop.storefront_reviewable_product(review_row.product_id) THEN RETURN 'review_unavailable'; END IF;
  IF review_row.local_order_id IS NOT NULL THEN
   PERFORM 1 FROM shop.demo_commerce_orders o WHERE o.id=review_row.local_order_id AND o.buyer_id=review_row.buyer_id FOR UPDATE;
   IF NOT FOUND OR shop.storefront_local_order_delivery(review_row.product_id,review_row.buyer_id,review_row.local_order_id) IS NULL
    THEN RETURN 'review_unavailable'; END IF;
  END IF;
 END IF;
 UPDATE shop.storefront_reviews SET status=CASE p_decision WHEN 'approve' THEN 'approved' ELSE 'rejected' END,
  moderated_at=statement_timestamp(),photo=CASE WHEN p_decision='reject' THEN NULL ELSE photo END
 WHERE id=p_id AND status='pending' AND buyer_id<>a;
 IF NOT FOUND THEN RETURN 'review_unavailable'; END IF;
 INSERT INTO shop.admin_audit(actor_id,action,target) VALUES (a,'storefront.review.'||p_decision,p_id::text);
 RETURN 'ok';
END $$;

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
    SELECT r.id FROM shop.storefront_reviews r LEFT JOIN shop.purchase_chat_threads t ON t.id=r.thread_id
    LEFT JOIN shop.demo_commerce_orders o ON o.id=r.local_order_id
    WHERE r.product_id=product AND r.status='approved' AND r.buyer_id<>actor AND coalesce(t.store_id,o.store_id)=seller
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
 PERFORM 1 FROM shop.storefront_reviews r LEFT JOIN shop.purchase_chat_threads t ON t.id=r.thread_id
    LEFT JOIN shop.demo_commerce_orders o ON o.id=r.local_order_id
 WHERE r.id=review AND r.product_id=product AND r.status='approved' AND r.buyer_id<>actor AND coalesce(t.store_id,o.store_id)=seller FOR UPDATE OF r;
 IF NOT FOUND THEN RETURN jsonb_build_object('error','review_unavailable'); END IF;

 INSERT INTO shop.storefront_review_complaints(review_id,store_id,scope,reason)
 VALUES(review,seller,scope,clean_reason) ON CONFLICT(review_id,store_id) DO NOTHING RETURNING * INTO item;
 IF NOT FOUND THEN RETURN jsonb_build_object('error','complaint_exists'); END IF;
 INSERT INTO shop.admin_audit(actor_id,action,target) VALUES(actor,'storefront.review_complaint.submit',item.id::text);
 RETURN jsonb_build_object('ok',true,'complaintId',item.id,'status','pending');
END;
$$;


-- An admin delivery update must not suppress the buyer's physical receipt confirmation.
CREATE OR REPLACE FUNCTION shop.demo_seller_settlement_status(o shop.demo_commerce_orders) RETURNS jsonb
LANGUAGE sql STABLE SET search_path=''
AS $$
 WITH f AS (
  SELECT greatest(0,(o.quote->>'subtotalMinor')::int-(o.quote->>'discountMinor')::int
    -(o.quote->>'creditMinor')::int-greatest(0,o.refunded_minor-coalesce((
     SELECT sum(r.shipping_refund_minor) FROM shop.demo_commerce_returns r WHERE r.order_id=o.id AND r.status='approved'
    ),0))-o.demo_fee_minor)::int AS due,
   EXISTS (SELECT 1 FROM shop.demo_commerce_disputes d WHERE d.order_id=o.id AND d.status='open') AS disputed,
   EXISTS (SELECT 1 FROM shop.demo_commerce_returns r WHERE r.order_id=o.id AND r.status='pending') AS pending_return,
   EXISTS (SELECT 1 FROM shop.demo_commerce_events e WHERE e.order_id=o.id AND
    ((e.actor_role='buyer' AND e.kind IN ('fulfillment_delivered','receipt_confirmed'))
      OR (o.quote->>'inventoryMode' IS DISTINCT FROM 'physical-v1'
          AND e.kind='fulfillment_delivered' AND e.actor_role='admin'))) AS verified,
   s.released_minor, s.released_at
  FROM (VALUES (1)) AS one(n)
  LEFT JOIN shop.demo_seller_settlements s ON s.order_id=o.id
 ), status AS (
  SELECT *,CASE WHEN released_minor IS NOT NULL AND disputed THEN 'post_payout_dispute'
   WHEN released_minor IS NOT NULL AND due<released_minor THEN 'adjustment_due'
   WHEN released_minor IS NOT NULL THEN 'released'
   WHEN o.payment_status='refunded' THEN 'refunded'
   WHEN o.payment_status NOT IN ('paid','partially_refunded') THEN 'unfunded'
   WHEN disputed THEN 'dispute_hold'
   WHEN pending_return THEN 'return_hold'
   WHEN o.fulfillment_status<>'delivered' OR NOT verified THEN 'awaiting_delivery'
   WHEN due=0 THEN 'nothing_due' ELSE 'ready' END AS state FROM f
 )
 SELECT jsonb_build_object('status',state,
   'sellerMinor',CASE WHEN o.payment_status IN ('paid','partially_refunded') THEN due ELSE 0 END,
   'releasedMinor',coalesce(released_minor,0),'releasedAt',released_at,
   'adjustmentMinor',greatest(0,coalesce(released_minor,0)-CASE WHEN o.payment_status='refunded' THEN 0 ELSE due END),
   'canConfirmReceipt',o.fulfillment_status='delivered' AND NOT verified
      AND o.payment_status IN ('paid','partially_refunded'))
 FROM status
$$;
COMMIT;
