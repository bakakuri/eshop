BEGIN;
CREATE TABLE shop.demo_product_reviews_store(
 buyer_id uuid NOT NULL REFERENCES shop.local_users(id) ON DELETE CASCADE,
 product_id text NOT NULL CHECK(product_id~'^[a-z0-9][a-z0-9_-]{0,159}$'),
 rating smallint NOT NULL CHECK(rating BETWEEN 1 AND 5),
 comment text NOT NULL CHECK(char_length(comment)<=1000),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(buyer_id,product_id)
);
ALTER TABLE shop.demo_product_reviews_store ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.demo_product_reviews_store FROM PUBLIC,eshop_public_app;

-- Use the exact order lines and quantities preserved at checkout, not the
-- current catalog. A legacy partial refund has no item allocation, so it
-- cannot prove any remaining quantity for the reviewed product.
CREATE FUNCTION shop.demo_product_review_has_units(p_order uuid,p_product text)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$
 SELECT EXISTS(
  SELECT 1
  FROM shop.demo_commerce_orders o
  CROSS JOIN LATERAL jsonb_array_elements(o.quote->'items') WITH ORDINALITY AS item(v,n)
  WHERE o.id=p_order AND o.payment_status IN ('paid','partially_refunded')
    AND item.v->>'id'=p_product
    AND NOT EXISTS(SELECT 1 FROM shop.demo_commerce_returns r WHERE r.order_id=o.id AND r.status='approved' AND r.line_items IS NULL)
    AND (item.v->>'quantity')::integer > coalesce((
        SELECT sum((returned.v->>'quantity')::integer)
        FROM shop.demo_commerce_returns r
        CROSS JOIN LATERAL jsonb_array_elements(r.line_items) AS returned(v)
        WHERE r.order_id=o.id AND r.status='approved' AND (returned.v->>'line')::integer=(item.n-1)
    ),0)
 );
$$;
REVOKE ALL ON FUNCTION shop.demo_product_review_has_units(uuid,text) FROM PUBLIC,eshop_public_app;

CREATE FUNCTION shop.demo_product_reviews(p_action text,p_product text,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE
 actor uuid:=shop.storefront_actor();
 candidate uuid;
 allowed boolean:=false;
 own_review jsonb;
 response_rating integer;
 response_comment text;
BEGIN
 IF actor IS NULL OR NOT EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=actor AND NOT u.blocked) THEN
  RETURN jsonb_build_object('error','unauthorized');
 END IF;
 IF p_action IS NULL OR p_action NOT IN ('get','save') OR p_product IS NULL OR p_product!~'^[a-z0-9][a-z0-9_-]{0,159}$' THEN
  RETURN jsonb_build_object('error','invalid');
 END IF;
 IF p_action='save' THEN
  IF jsonb_typeof(p_data) IS DISTINCT FROM 'object'
    OR jsonb_typeof(p_data->'rating') IS DISTINCT FROM 'number'
    OR p_data->>'rating' !~ '^[1-5]$'
    OR jsonb_typeof(p_data->'comment') IS DISTINCT FROM 'string'
    OR char_length(p_data->>'comment')>1000 THEN
   RETURN jsonb_build_object('error','invalid');
  END IF;
  response_rating:=(p_data->>'rating')::integer;
  response_comment:=btrim(p_data->>'comment');
  -- Refund approval and purchase transitions lock the parent order first.
  -- Recheck its quantities after acquiring that same lock before writing.
  FOR candidate IN SELECT o.id FROM shop.demo_commerce_orders o
    WHERE o.buyer_id=actor AND o.payment_status IN ('paid','partially_refunded')
      AND shop.demo_product_review_has_units(o.id,p_product)
    ORDER BY o.created_at DESC,o.id
  LOOP
   PERFORM 1 FROM shop.demo_commerce_orders o WHERE o.id=candidate AND o.buyer_id=actor FOR UPDATE;
   IF FOUND AND shop.demo_product_review_has_units(candidate,p_product) THEN
    allowed:=true;
    EXIT;
   END IF;
  END LOOP;
  IF NOT allowed THEN RETURN jsonb_build_object('error','not_eligible'); END IF;
  INSERT INTO shop.demo_product_reviews_store AS review (buyer_id,product_id,rating,comment)
   VALUES(actor,p_product,response_rating,response_comment)
  ON CONFLICT (buyer_id,product_id) DO UPDATE SET rating=EXCLUDED.rating,comment=EXCLUDED.comment,updated_at=clock_timestamp()
  RETURNING jsonb_build_object('rating',review.rating,'comment',review.comment,'updatedAt',review.updated_at) INTO own_review;
 ELSE
  SELECT EXISTS(
   SELECT 1 FROM shop.demo_commerce_orders o WHERE o.buyer_id=actor
    AND o.payment_status IN ('paid','partially_refunded') AND shop.demo_product_review_has_units(o.id,p_product)
  ) INTO allowed;
  SELECT jsonb_build_object('rating',review.rating,'comment',review.comment,'updatedAt',review.updated_at)
   INTO own_review FROM shop.demo_product_reviews_store review
   WHERE review.buyer_id=actor AND review.product_id=p_product;
 END IF;
 RETURN jsonb_build_object('mode','demo','eligible',allowed,'review',own_review);
END;
$$;
REVOKE ALL ON FUNCTION shop.demo_product_reviews(text,text,jsonb) FROM PUBLIC,eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.demo_product_reviews(text,text,jsonb) TO eshop_public_app;
COMMIT;
