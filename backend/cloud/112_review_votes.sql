BEGIN;
CREATE TABLE shop.storefront_review_votes (
 review_id uuid NOT NULL REFERENCES shop.storefront_reviews(id) ON DELETE CASCADE,
 account_id uuid NOT NULL REFERENCES shop.local_users(id) ON DELETE CASCADE,
 direction smallint NOT NULL CHECK (direction IN (-1,1)),
 updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 PRIMARY KEY (review_id,account_id)
);
CREATE INDEX storefront_review_votes_account ON shop.storefront_review_votes(account_id);
ALTER TABLE shop.storefront_review_votes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.storefront_review_votes FROM PUBLIC,eshop_public_app;

-- Internal summary: never expose the account IDs, including for own votes.
CREATE FUNCTION shop.storefront_review_vote_summary(p_review uuid,p_actor uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path=''
AS $$
 SELECT jsonb_build_object('reviewId',p_review,
  'up',count(*) FILTER(WHERE v.direction=1),
  'down',count(*) FILTER(WHERE v.direction=-1),
  'mine',CASE max(v.direction) FILTER(WHERE v.account_id=p_actor) WHEN 1 THEN 'up' WHEN -1 THEN 'down' END)
 FROM shop.storefront_review_votes v WHERE v.review_id=p_review
$$;
REVOKE ALL ON FUNCTION shop.storefront_review_vote_summary(uuid,uuid) FROM PUBLIC,eshop_public_app;

CREATE FUNCTION shop.storefront_review_votes(p_product text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_actor();
BEGIN
 IF NOT shop.storefront_public_product(p_product) THEN RETURN NULL; END IF;
 IF NOT EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=a AND NOT u.blocked) THEN a:=NULL; END IF;
 -- Match these two independently limited storefront streams (standard and photos).
 RETURN (
  WITH listed AS (
   (SELECT id FROM shop.storefront_reviews WHERE product_id=p_product AND status='approved' ORDER BY created_at DESC,id LIMIT 20)
   UNION
   (SELECT id FROM shop.storefront_reviews WHERE product_id=p_product AND status='approved' AND photo IS NOT NULL ORDER BY created_at DESC,id LIMIT 20)
  )
  SELECT coalesce(jsonb_agg(shop.storefront_review_vote_summary(l.id,a) ORDER BY l.id),'[]'::jsonb) FROM listed l
 );
END $$;

CREATE FUNCTION shop.storefront_review_vote(p_review uuid,p_direction text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_actor(); p text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=a AND NOT u.blocked) THEN RETURN jsonb_build_object('error','unauthorized'); END IF;
 IF p_review IS NULL OR p_direction IS NULL OR p_direction NOT IN ('up','down','clear') THEN RETURN jsonb_build_object('error','invalid'); END IF;
 -- Serialize updates to this review, including status changes made by moderators.
 SELECT r.product_id INTO p FROM shop.storefront_reviews r WHERE r.id=p_review AND r.status='approved' FOR UPDATE;
 IF NOT FOUND OR NOT shop.storefront_public_product(p) THEN RETURN jsonb_build_object('error','review_unavailable'); END IF;
 IF p_direction='clear' THEN
  DELETE FROM shop.storefront_review_votes WHERE review_id=p_review AND account_id=a;
 ELSE
  INSERT INTO shop.storefront_review_votes AS v (review_id,account_id,direction)
  VALUES (p_review,a,CASE p_direction WHEN 'up' THEN 1 ELSE -1 END)
  ON CONFLICT (review_id,account_id) DO UPDATE SET direction=excluded.direction,updated_at=statement_timestamp()
  WHERE v.direction<>excluded.direction;
 END IF;
 RETURN shop.storefront_review_vote_summary(p_review,a);
END $$;
REVOKE ALL ON FUNCTION shop.storefront_review_votes(text),shop.storefront_review_vote(uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.storefront_review_votes(text),shop.storefront_review_vote(uuid,text) TO eshop_public_app;
COMMIT;
