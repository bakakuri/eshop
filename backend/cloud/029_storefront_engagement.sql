-- Verified-purchase reviews and opt-in, one-shot in-app restock alerts.
CREATE TABLE IF NOT EXISTS shop.storefront_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 product_id text NOT NULL REFERENCES shop.catalog_products(id) ON DELETE CASCADE,
 buyer_id uuid NOT NULL REFERENCES shop.local_users(id) ON DELETE CASCADE,
 thread_id uuid NOT NULL UNIQUE REFERENCES shop.purchase_chat_threads(id) ON DELETE CASCADE,
 rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
 body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 1000),
 photo bytea CHECK (octet_length(photo) BETWEEN 67 AND 268000),
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 moderated_at timestamptz,
 UNIQUE(buyer_id,product_id)
);
CREATE INDEX IF NOT EXISTS storefront_reviews_public ON shop.storefront_reviews(product_id,created_at DESC,id) WHERE status='approved';
CREATE INDEX IF NOT EXISTS storefront_reviews_queue ON shop.storefront_reviews(created_at,id) WHERE status='pending';
CREATE TABLE IF NOT EXISTS shop.storefront_restock (
 account_id uuid NOT NULL REFERENCES shop.local_users(id) ON DELETE CASCADE,
 product_id text NOT NULL REFERENCES shop.catalog_products(id) ON DELETE CASCADE,
 requested_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 notified_at timestamptz,
 read_at timestamptz,
 PRIMARY KEY(account_id,product_id),
 CHECK (read_at IS NULL OR notified_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS storefront_restock_pending ON shop.storefront_restock(product_id,account_id) WHERE notified_at IS NULL;
ALTER TABLE shop.storefront_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.storefront_restock ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.storefront_reviews,shop.storefront_restock FROM PUBLIC,eshop_public_app;
CREATE INDEX IF NOT EXISTS storefront_delivered_item ON shop.purchase_chat_threads(buyer_id,product_id,milestone_at DESC,id) WHERE milestone='delivered';

CREATE OR REPLACE FUNCTION shop.storefront_actor() RETURNS uuid
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$ SELECT nullif(current_setting('eshop.storefront_actor',true),'')::uuid $$;
CREATE OR REPLACE FUNCTION shop.storefront_founder(a uuid) RETURNS boolean
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$ SELECT EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=a AND u.is_founder AND u.role='admin' AND NOT u.blocked) $$;

CREATE OR REPLACE FUNCTION shop.storefront_public_product(p_product text) RETURNS boolean
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$
 SELECT EXISTS(
  SELECT 1 FROM shop.catalog_products p JOIN shop.product_details d ON d.product_id=p.id
  JOIN shop.product_inventory i ON i.product_id=p.id
  LEFT JOIN shop.seller_stores s ON s.id=d.seller_id
  WHERE p.id=p_product AND p.status='active' AND (d.seller_id IS NULL OR s.status='approved') AND NOT d.is_demo AND p.payload->'demo' IS DISTINCT FROM 'true'::jsonb
  AND EXISTS(
   WITH RECURSIVE tree AS (
    SELECT id,parent_id,enabled FROM shop.categories WHERE id=d.category_id
    UNION SELECT c.id,c.parent_id,c.enabled FROM shop.categories c JOIN tree t ON t.parent_id=c.id
   ) SELECT 1 FROM tree WHERE parent_id IS NULL AND NOT EXISTS (SELECT 1 FROM tree WHERE NOT enabled)
  )
 )
$$;

-- Deliberately exclude synthetic test inventory even if a test operator edits its stock.
CREATE OR REPLACE FUNCTION shop.storefront_restockable(p_product text) RETURNS boolean
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$
 SELECT shop.storefront_public_product(p_product) AND EXISTS(
  SELECT 1 FROM shop.catalog_products p JOIN shop.product_details d ON d.product_id=p.id
  JOIN shop.seller_stores s ON s.id=d.seller_id JOIN shop.local_users u ON u.id=s.owner_id
  WHERE p.id=p_product AND s.status='approved' AND NOT u.blocked
   AND (u.role IN ('customer','catalog_manager','order_manager') OR (u.role='admin' AND u.is_founder))
   AND NOT (p.payload ? 'testBatch')
   AND left(lower(btrim(coalesce(p.payload->>'title',p.payload->>'name',''))),9)<>'[სატესტო]'
   AND length(btrim(coalesce(p.payload->>'title',p.payload->>'name','')))>0
   AND CASE WHEN jsonb_typeof(p.payload->'price')='number' THEN (p.payload->>'price')::numeric BETWEEN 0 AND 1000000 ELSE false END
   AND p.payload->>'currency' IN ('GBP','EUR','GEL','USD')
   AND EXISTS(SELECT 1 FROM shop.local_users f WHERE f.is_founder AND f.role='admin' AND NOT f.blocked)
 )
$$;

CREATE OR REPLACE FUNCTION shop.storefront_sellable(p_product text) RETURNS boolean
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$
 SELECT shop.storefront_restockable(p_product) AND EXISTS(
  SELECT 1 FROM shop.catalog_products p JOIN shop.product_inventory i ON i.product_id=p.id
  WHERE p.id=p_product AND i.on_hand>i.reserved
   AND CASE WHEN EXISTS(SELECT 1 FROM shop.variants v WHERE v.product_id=p.id)
     OR jsonb_array_length(case when jsonb_typeof(p.payload->'variants')='array' then p.payload->'variants' else '[]'::jsonb end)>0
    THEN EXISTS (
     SELECT 1 FROM shop.variants v JOIN shop.variant_inventory vi ON vi.variant_id=v.id AND vi.product_id=p.id
     WHERE v.product_id=p.id AND v.enabled AND vi.on_hand>vi.reserved AND coalesce(v.price,0) BETWEEN 0 AND 1000000
      AND NOT EXISTS (
       SELECT 1 FROM shop.option_groups g WHERE g.product_id=p.id AND NOT EXISTS (
        SELECT 1 FROM shop.option_values ov WHERE ov.product_id=g.product_id AND ov.group_id=g.group_id
         AND ov.value=v.options->>g.group_id AND (ov.stock_limit IS NULL OR ov.stock_limit>0)
       )
      )
      AND NOT EXISTS (
       SELECT 1 FROM jsonb_array_elements(case when jsonb_typeof(p.payload->'optionGroups')='array' then p.payload->'optionGroups' else '[]'::jsonb end) g
       WHERE NOT coalesce((g->'values') ? (v.options->>(g->>'id')),false)
          OR coalesce((g->'unavailableValues') ? (v.options->>(g->>'id')),false)
          OR (CASE WHEN jsonb_typeof(coalesce(g->'stockByValue',g->'stock',p.payload->'variantStock'->(g->>'id'))->(v.options->>(g->>'id')))='number'
              THEN (coalesce(g->'stockByValue',g->'stock',p.payload->'variantStock'->(g->>'id'))->>(v.options->>(g->>'id')))::numeric<=0 ELSE false END)
      )
    )
    ELSE NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(case when jsonb_typeof(p.payload->'optionGroups')='array' then p.payload->'optionGroups' else '[]'::jsonb end) g
      WHERE NOT EXISTS (
       SELECT 1 FROM jsonb_array_elements_text(case when jsonb_typeof(g->'values')='array' then g->'values' else '[]'::jsonb end) x(choice)
       LEFT JOIN shop.option_values ov ON ov.product_id=p.id AND ov.group_id=g->>'id' AND ov.value=x.choice
       WHERE NOT coalesce((g->'unavailableValues') ? x.choice,false) AND (ov.stock_limit IS NULL OR ov.stock_limit>0)
       AND CASE WHEN jsonb_typeof(coalesce(g->'stockByValue',g->'stock',p.payload->'variantStock'->(g->>'id'))->x.choice)='number'
         THEN (coalesce(g->'stockByValue',g->'stock',p.payload->'variantStock'->(g->>'id'))->>x.choice)::numeric>0 ELSE true END
      )
    )
   END
 )
$$;

CREATE OR REPLACE FUNCTION shop.storefront_queue_restock(p_product text) RETURNS void
 LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM shop.storefront_restock WHERE product_id=p_product AND notified_at IS NULL)
 AND shop.storefront_sellable(p_product) THEN
  WITH targets AS (
   SELECT r.account_id FROM shop.storefront_restock r WHERE r.product_id=p_product AND r.notified_at IS NULL
   ORDER BY r.account_id LIMIT 250 FOR UPDATE SKIP LOCKED
  )
  UPDATE shop.storefront_restock r SET notified_at=statement_timestamp()
  FROM targets t WHERE r.product_id=p_product AND r.account_id=t.account_id AND r.notified_at IS NULL;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION shop.storefront_stock_changed() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
BEGIN
 BEGIN
  IF TG_TABLE_NAME='catalog_products' THEN
   PERFORM shop.storefront_queue_restock(NEW.id);
  ELSE
   PERFORM shop.storefront_queue_restock(NEW.product_id);
  END IF;
 EXCEPTION WHEN OTHERS THEN
  -- Inventory must still commit; private inbox reconciliation retries later.
  RAISE WARNING 'ShopEasy restock enqueue deferred (%).',SQLSTATE;
 END;
 RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS storefront_restock_product ON shop.product_inventory;
CREATE TRIGGER storefront_restock_product AFTER INSERT OR UPDATE OF on_hand,reserved ON shop.product_inventory
 FOR EACH ROW EXECUTE FUNCTION shop.storefront_stock_changed();
DROP TRIGGER IF EXISTS storefront_restock_variant_quantity ON shop.variant_inventory;
CREATE TRIGGER storefront_restock_variant_quantity AFTER INSERT OR UPDATE OF on_hand,reserved ON shop.variant_inventory
 FOR EACH ROW EXECUTE FUNCTION shop.storefront_stock_changed();
DROP TRIGGER IF EXISTS storefront_restock_variant_enabled ON shop.variants;
CREATE TRIGGER storefront_restock_variant_enabled AFTER INSERT OR UPDATE OF enabled ON shop.variants
 FOR EACH ROW EXECUTE FUNCTION shop.storefront_stock_changed();
DROP TRIGGER IF EXISTS storefront_restock_listing ON shop.catalog_products;
CREATE TRIGGER storefront_restock_listing AFTER UPDATE OF payload ON shop.catalog_products
 FOR EACH ROW EXECUTE FUNCTION shop.storefront_stock_changed();

CREATE OR REPLACE FUNCTION shop.storefront_delivery(p_product text,a uuid) RETURNS uuid
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$
 SELECT t.id FROM shop.purchase_chat_threads t
 WHERE t.product_id=p_product AND t.buyer_id=a AND t.milestone='delivered'
 AND EXISTS(SELECT 1 FROM shop.purchase_chat_messages m WHERE m.thread_id=t.id AND m.milestone='delivered' AND m.sender_id=a)
 ORDER BY t.milestone_at DESC NULLS LAST,t.id LIMIT 1
$$;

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
   'canReview',shop.storefront_delivery(p_product,a) IS NOT NULL,
   'canSubscribe',shop.storefront_restockable(p_product) AND NOT shop.storefront_sellable(p_product),
   'subscription',(SELECT CASE WHEN s.notified_at IS NULL THEN 'waiting' ELSE 'notified' END FROM shop.storefront_restock s WHERE s.product_id=p_product AND s.account_id=a)
 ) INTO answer;
 RETURN answer;
END $$;

CREATE OR REPLACE FUNCTION shop.storefront_review_add(p_product text,p_rating smallint,p_text text,p_photo bytea) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_actor(); t uuid;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=a AND NOT u.blocked) THEN RETURN 'unauthorized'; END IF;
 IF NOT shop.storefront_public_product(p_product) THEN RETURN 'unavailable'; END IF;
 IF p_rating IS NULL OR p_rating NOT BETWEEN 1 AND 5 OR p_text IS NULL OR length(btrim(p_text)) NOT BETWEEN 1 AND 1000
 OR (p_photo IS NOT NULL AND (octet_length(p_photo) NOT BETWEEN 67 AND 268000 OR substring(p_photo FOR 8)<>decode('89504e470d0a1a0a','hex')))
 THEN RETURN 'invalid'; END IF;
 t:=shop.storefront_delivery(p_product,a);
 IF t IS NULL THEN RETURN 'delivery_required'; END IF;
 INSERT INTO shop.storefront_reviews(product_id,buyer_id,thread_id,rating,body,photo)
 VALUES(p_product,a,t,p_rating,btrim(p_text),p_photo) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RETURN 'review_exists'; END IF;
 RETURN 'ok';
END $$;

CREATE OR REPLACE FUNCTION shop.storefront_review_queue() RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
BEGIN
 IF NOT shop.storefront_founder(shop.storefront_actor()) THEN RETURN NULL; END IF;
 RETURN coalesce((SELECT jsonb_agg(row) FROM (
  SELECT r.id,r.product_id AS "productId",left(coalesce(p.payload->>'title',p.payload->>'name',r.product_id),160) AS title,
   r.rating,r.body AS text,r.photo IS NOT NULL AS "hasPhoto",r.created_at AS "createdAt"
  FROM shop.storefront_reviews r JOIN shop.catalog_products p ON p.id=r.product_id
  WHERE r.status='pending' ORDER BY r.created_at,r.id LIMIT 40
 ) row),'[]'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION shop.storefront_review_moderate(p_id uuid,p_decision text) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_actor();
BEGIN
 IF NOT shop.storefront_founder(a) THEN RETURN 'founder_required'; END IF;
 IF p_decision NOT IN ('approve','reject') OR p_decision IS NULL THEN RETURN 'invalid'; END IF;
 UPDATE shop.storefront_reviews SET status=CASE p_decision WHEN 'approve' THEN 'approved' ELSE 'rejected' END,
  moderated_at=statement_timestamp(),photo=CASE WHEN p_decision='reject' THEN NULL ELSE photo END
 WHERE id=p_id AND status='pending' AND buyer_id<>a;
 IF NOT FOUND THEN RETURN 'review_unavailable'; END IF;
 INSERT INTO shop.admin_audit(actor_id,action,target) VALUES (a,'storefront.review.'||p_decision,p_id::text);
 RETURN 'ok';
END $$;

CREATE OR REPLACE FUNCTION shop.storefront_review_image(p_id uuid) RETURNS bytea
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT r.photo FROM shop.storefront_reviews r WHERE r.id=p_id AND
 ((r.status='approved' AND shop.storefront_public_product(r.product_id))
 OR (r.status='pending' AND shop.storefront_founder(shop.storefront_actor())))
$$;

CREATE OR REPLACE FUNCTION shop.storefront_restock_change(p_product text,p_action text) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_actor();
BEGIN
 IF NOT EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=a AND NOT u.blocked) THEN RETURN 'unauthorized'; END IF;
 IF p_action='unsubscribe' THEN
  DELETE FROM shop.storefront_restock WHERE account_id=a AND product_id=p_product;
 ELSIF p_action='read' THEN
  UPDATE shop.storefront_restock SET read_at=coalesce(read_at,statement_timestamp())
  WHERE account_id=a AND product_id=p_product AND notified_at IS NOT NULL;
 ELSIF p_action='subscribe' THEN
  IF NOT shop.storefront_restockable(p_product) THEN RETURN 'unavailable'; END IF;
  IF shop.storefront_sellable(p_product) THEN RETURN 'already_available'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('eshop:restock:'||a::text));
  IF (SELECT count(*) FROM shop.storefront_restock WHERE account_id=a)>=100 AND
    NOT EXISTS (SELECT 1 FROM shop.storefront_restock WHERE account_id=a AND product_id=p_product) THEN RETURN 'subscription_limit'; END IF;
  INSERT INTO shop.storefront_restock(account_id,product_id) VALUES(a,p_product)
  ON CONFLICT(account_id,product_id) DO NOTHING;
 ELSE RETURN 'invalid';
 END IF;
 RETURN 'ok';
END $$;

CREATE OR REPLACE FUNCTION shop.storefront_restock_inbox() RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_actor(); answer jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=a AND NOT u.blocked) THEN RETURN NULL; END IF;
 -- Reconcile opt-ins racing a stock commit and reenabled store/category/option flags.
 UPDATE shop.storefront_restock r SET notified_at=statement_timestamp()
 WHERE r.account_id=a AND r.notified_at IS NULL AND shop.storefront_sellable(r.product_id);
 SELECT jsonb_build_object(
  'unread',(SELECT count(*) FROM shop.storefront_restock s WHERE s.account_id=a AND notified_at IS NOT NULL AND read_at IS NULL),
  'notices',coalesce((SELECT jsonb_agg(row) FROM (
   SELECT r.product_id AS "productId",left(coalesce(p.payload->>'title',p.payload->>'name',r.product_id),160) AS title,
   r.notified_at AS "createdAt",r.read_at IS NOT NULL AS "read",shop.storefront_sellable(r.product_id) AS "availableNow"
   FROM shop.storefront_restock r JOIN shop.catalog_products p ON p.id=r.product_id
   WHERE account_id=a AND notified_at IS NOT NULL ORDER BY notified_at DESC,r.product_id LIMIT 100
  ) row),'[]'::jsonb),
  'waiting',coalesce((SELECT jsonb_agg(row) FROM (
   SELECT r.product_id AS "productId",left(coalesce(p.payload->>'title',p.payload->>'name',r.product_id),160) AS title
   FROM shop.storefront_restock r JOIN shop.catalog_products p ON p.id=r.product_id
   WHERE account_id=a AND notified_at IS NULL ORDER BY requested_at DESC,r.product_id LIMIT 100
  ) row),'[]'::jsonb)
 ) INTO answer;
 RETURN answer;
END $$;

REVOKE ALL ON FUNCTION shop.storefront_actor(),shop.storefront_founder(uuid),shop.storefront_public_product(text),shop.storefront_restockable(text),shop.storefront_sellable(text),
 shop.storefront_queue_restock(text),shop.storefront_stock_changed(),shop.storefront_delivery(text,uuid),shop.storefront_product_engagement(text),
 shop.storefront_review_add(text,smallint,text,bytea),shop.storefront_review_queue(),shop.storefront_review_moderate(uuid,text),shop.storefront_review_image(uuid),
 shop.storefront_restock_change(text,text),shop.storefront_restock_inbox() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.storefront_product_engagement(text),shop.storefront_review_add(text,smallint,text,bytea),shop.storefront_review_queue(),
 shop.storefront_review_moderate(uuid,text),shop.storefront_review_image(uuid),shop.storefront_restock_change(text,text),shop.storefront_restock_inbox() TO eshop_public_app;
