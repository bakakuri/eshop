BEGIN;
CREATE TABLE shop.catalog_questions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id text NOT NULL REFERENCES shop.catalog_products(id) ON DELETE CASCADE,
 buyer_id uuid NOT NULL REFERENCES shop.local_users(id) ON DELETE CASCADE,
 question text NOT NULL CHECK(length(btrim(question)) BETWEEN 5 AND 500),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','public','hidden')),
 answer text CHECK(length(btrim(answer)) BETWEEN 2 AND 800),
 answer_status text CHECK(answer_status IN ('pending','public','hidden')),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE INDEX catalog_questions_by_listing ON shop.catalog_questions(product_id,created_at DESC,id);
CREATE INDEX catalog_questions_public_queue ON shop.catalog_questions(created_at DESC,id) WHERE status='pending' OR answer_status='pending';
CREATE TABLE shop.catalog_question_reports (
 question_id uuid NOT NULL REFERENCES shop.catalog_questions(id) ON DELETE CASCADE,
 actor_id uuid NOT NULL REFERENCES shop.local_users(id) ON DELETE CASCADE,
 reported_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 PRIMARY KEY(question_id,actor_id)
);
CREATE TABLE shop.followed_seller_stores (
 follower_id uuid NOT NULL REFERENCES shop.local_users(id) ON DELETE CASCADE,
 store_id uuid NOT NULL REFERENCES shop.seller_stores(id) ON DELETE CASCADE,
 followed_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 PRIMARY KEY(follower_id,store_id)
);
CREATE TABLE shop.catalog_publication_dates (
 product_id text PRIMARY KEY REFERENCES shop.catalog_products(id) ON DELETE CASCADE,
 published_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE INDEX catalog_publication_dates_by_time ON shop.catalog_publication_dates(published_at DESC,product_id);
ALTER TABLE shop.catalog_publication_dates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.catalog_publication_dates FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
CREATE FUNCTION shop.record_community_publication() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$ BEGIN
 IF NEW.status='active' AND (TG_OP='INSERT' OR OLD.status<>'active') THEN
  INSERT INTO shop.catalog_publication_dates(product_id) VALUES(NEW.id) ON CONFLICT(product_id) DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER record_community_publication AFTER INSERT OR UPDATE OF payload ON shop.catalog_products
 FOR EACH ROW EXECUTE FUNCTION shop.record_community_publication();
REVOKE ALL ON FUNCTION shop.record_community_publication() FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
ALTER TABLE shop.catalog_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.catalog_question_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.followed_seller_stores ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.catalog_questions, shop.catalog_question_reports, shop.followed_seller_stores FROM PUBLIC,eshop_public_app,eshop_owner_runtime;

CREATE FUNCTION shop.community_public_store(p_store uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$ SELECT EXISTS(SELECT 1 FROM shop.seller_stores s WHERE s.id=p_store AND shop.purchase_chat_store_active(s.id,s.owner_id)) $$;

CREATE FUNCTION shop.community_product_store(p_product text) RETURNS uuid
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$ SELECT d.seller_id FROM shop.product_details d WHERE d.product_id=p_product AND shop.community_public_store(d.seller_id)
 AND shop.storefront_public_product(d.product_id) $$;

CREATE FUNCTION shop.storefront_community(p_action text,p_product text DEFAULT NULL,p_store uuid DEFAULT NULL,p_id uuid DEFAULT NULL,p_text text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_actor(); owner uuid; answer jsonb; q shop.catalog_questions%ROWTYPE; founder boolean:=false; is_owner boolean:=false;
BEGIN
 IF a IS NOT NULL AND NOT EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=a AND NOT u.blocked) THEN a:=NULL; END IF;
 IF p_action IN ('questions','ask','reply','report') THEN
  p_store:=shop.community_product_store(p_product);
  IF p_store IS NULL THEN RETURN jsonb_build_object('error','unavailable'); END IF;
 END IF;
 SELECT s.owner_id INTO owner FROM shop.seller_stores s WHERE s.id=p_store AND shop.community_public_store(s.id);
 is_owner:=coalesce(a=owner,false);
 IF p_action='questions' THEN
  SELECT coalesce(jsonb_agg(x),'[]'::jsonb) INTO answer FROM (
   SELECT id,question,
     CASE WHEN answer_status='public' OR is_owner THEN catalog_questions.answer ELSE NULL END AS answer,
     status,CASE WHEN is_owner THEN answer_status ELSE NULL END AS "answerStatus",created_at AS "createdAt"
    FROM shop.catalog_questions WHERE product_id=p_product
    AND (status='public' OR (status='pending' AND (buyer_id=a OR is_owner)))
    ORDER BY created_at DESC,id LIMIT 30
  ) x;
  RETURN jsonb_build_object('questions',answer,'canAsk',a IS NOT NULL AND NOT is_owner,'canReply',is_owner);
 END IF;
 IF p_action='store' THEN
  IF owner IS NULL THEN RETURN jsonb_build_object('error','unavailable'); END IF;
  RETURN jsonb_build_object('canFollow',a IS NOT NULL AND NOT is_owner,'following',EXISTS(
   SELECT 1 FROM shop.followed_seller_stores f WHERE f.follower_id=a AND f.store_id=p_store));
 END IF;
 IF a IS NULL THEN RETURN jsonb_build_object('error','unauthorized'); END IF;
 IF p_action='feed' THEN
  RETURN jsonb_build_object('stores',(SELECT coalesce(jsonb_agg(x),'[]'::jsonb) FROM (
   SELECT s.id,s.name,f.followed_at AS "followedAt" FROM shop.followed_seller_stores f JOIN shop.seller_stores s ON s.id=f.store_id
   WHERE f.follower_id=a AND shop.community_public_store(s.id) ORDER BY f.followed_at DESC,s.id LIMIT 150
  ) x),'products',(SELECT coalesce(jsonb_agg(y),'[]'::jsonb) FROM (
   SELECT p.id,p.payload->>'title' AS title,s.name AS "storeName",p.payload->>'image' AS image,
    p.payload->'price' AS price,p.payload->>'currency' AS currency,coalesce(visible.published_at,p.created_at) AS "createdAt"
   FROM shop.followed_seller_stores f JOIN shop.seller_stores s ON s.id=f.store_id
   JOIN shop.product_details d ON d.seller_id=s.id JOIN shop.catalog_products p ON p.id=d.product_id
   LEFT JOIN shop.catalog_publication_dates visible ON visible.product_id=p.id
   WHERE f.follower_id=a AND shop.community_public_store(s.id) AND shop.storefront_public_product(d.product_id)
   ORDER BY coalesce(visible.published_at,p.created_at) DESC,p.id LIMIT 60
  ) y));
 END IF;
 IF p_action IN ('follow','unfollow') THEN
  PERFORM pg_advisory_xact_lock(hashtextextended('easyshop:store-follow:'||a::text,0));
  IF p_action='unfollow' THEN
   DELETE FROM shop.followed_seller_stores f WHERE f.follower_id=a AND f.store_id=p_store;
  ELSE
   IF owner IS NULL THEN RETURN jsonb_build_object('error','unavailable'); END IF;
   IF is_owner THEN RETURN jsonb_build_object('error','forbidden'); END IF;
   IF (SELECT count(*) FROM shop.followed_seller_stores WHERE follower_id=a)>=150 AND
    NOT EXISTS(SELECT 1 FROM shop.followed_seller_stores f WHERE f.follower_id=a AND f.store_id=p_store)
    THEN RETURN jsonb_build_object('error','follow_limit'); END IF;
   INSERT INTO shop.followed_seller_stores(follower_id,store_id) VALUES(a,p_store) ON CONFLICT DO NOTHING;
  END IF;
  RETURN jsonb_build_object('following',p_action='follow');
 END IF;
 IF p_action='ask' THEN
  IF is_owner THEN RETURN jsonb_build_object('error','forbidden'); END IF;
  IF p_text IS NULL OR length(btrim(p_text)) NOT BETWEEN 5 AND 500 THEN RETURN jsonb_build_object('error','invalid'); END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('easyshop:product-questions:'||a::text,0));
  IF (SELECT count(*) FROM shop.catalog_questions WHERE buyer_id=a AND created_at>=statement_timestamp()-interval '1 day')>=10
    THEN RETURN jsonb_build_object('error','question_limit'); END IF;
  IF EXISTS(SELECT 1 FROM shop.catalog_questions WHERE buyer_id=a AND product_id=p_product AND question=btrim(p_text) AND status<>'hidden')
    THEN RETURN jsonb_build_object('error','question_duplicate'); END IF;
  INSERT INTO shop.catalog_questions(product_id,buyer_id,question) VALUES(p_product,a,btrim(p_text)) RETURNING * INTO q;
  RETURN jsonb_build_object('id',q.id,'status','pending');
 END IF;
 IF p_action IN ('reply','report') THEN
  SELECT * INTO q FROM shop.catalog_questions WHERE id=p_id AND product_id=p_product AND status='public' FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','unavailable'); END IF;
  IF p_action='reply' THEN
   IF NOT is_owner THEN RETURN jsonb_build_object('error','forbidden'); END IF;
   IF p_text IS NULL OR length(btrim(p_text)) NOT BETWEEN 2 AND 800 THEN RETURN jsonb_build_object('error','invalid'); END IF;
   UPDATE shop.catalog_questions SET answer=btrim(p_text),answer_status='pending' WHERE id=q.id;
  ELSE
   PERFORM pg_advisory_xact_lock(hashtextextended('easyshop:question-report:'||a::text,0));
   IF (SELECT count(*) FROM shop.catalog_question_reports WHERE actor_id=a AND reported_at>=statement_timestamp()-interval '1 day')>=12
    THEN RETURN jsonb_build_object('error','question_limit'); END IF;
   INSERT INTO shop.catalog_question_reports(question_id,actor_id) VALUES(q.id,a) ON CONFLICT DO NOTHING;
  END IF;
  RETURN jsonb_build_object('ok',true);
 END IF;
 founder:=shop.storefront_founder(a);
 IF NOT founder THEN RETURN jsonb_build_object('error','forbidden'); END IF;
 IF p_action='moderation' THEN
  SELECT coalesce(jsonb_agg(m),'[]'::jsonb) INTO answer FROM (
   SELECT q2.id,q2.product_id AS "productId",q2.question,q2.answer,q2.status,q2.answer_status AS "answerStatus",
     q2.created_at AS "createdAt",(SELECT count(*) FROM shop.catalog_question_reports r WHERE r.question_id=q2.id)::int AS reports
   FROM shop.catalog_questions q2 WHERE q2.status='pending' OR q2.answer_status='pending' OR
     EXISTS(SELECT 1 FROM shop.catalog_question_reports r WHERE r.question_id=q2.id)
   ORDER BY q2.created_at DESC,q2.id LIMIT 50
  ) m;
  RETURN jsonb_build_object('queue',answer);
 END IF;
 IF p_action IN ('publish_question','hide_question','publish_answer','hide_answer','dismiss_reports') THEN
  SELECT * INTO q FROM shop.catalog_questions WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','unavailable'); END IF;
  IF p_action='publish_question' THEN
   IF shop.community_product_store(q.product_id) IS NULL THEN RETURN jsonb_build_object('error','unavailable'); END IF;
   UPDATE shop.catalog_questions SET status='public' WHERE id=q.id;
  ELSIF p_action='hide_question' THEN
   UPDATE shop.catalog_questions SET status='hidden',answer_status=CASE WHEN catalog_questions.answer IS NULL THEN NULL ELSE 'hidden' END WHERE id=q.id;
   DELETE FROM shop.catalog_question_reports WHERE question_id=q.id;
  ELSIF p_action='publish_answer' THEN
   IF q.status<>'public' OR q.answer_status IS DISTINCT FROM 'pending' OR shop.community_product_store(q.product_id) IS NULL THEN RETURN jsonb_build_object('error','unavailable'); END IF;
   UPDATE shop.catalog_questions SET answer_status='public' WHERE id=q.id;
  ELSIF p_action='hide_answer' THEN
   UPDATE shop.catalog_questions SET answer_status=CASE WHEN catalog_questions.answer IS NULL THEN NULL ELSE 'hidden' END WHERE id=q.id;
  ELSE
   DELETE FROM shop.catalog_question_reports WHERE question_id=q.id;
  END IF;
  RETURN jsonb_build_object('ok',true);
 END IF;
 RETURN jsonb_build_object('error','invalid');
END $$;

REVOKE ALL ON FUNCTION shop.community_public_store(uuid),shop.community_product_store(text),shop.storefront_community(text,text,uuid,uuid,text) FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
GRANT EXECUTE ON FUNCTION shop.storefront_community(text,text,uuid,uuid,text) TO eshop_public_app;
COMMIT;
