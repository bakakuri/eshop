-- One simulated checkout, separate seller orders. No live payments, stock mutations,
-- seller transfers or customer balances. Existing single-seller orders are unchanged.
BEGIN;
CREATE TABLE shop.demo_marketplace_checkouts (
 id uuid PRIMARY KEY,
 buyer_id uuid NOT NULL REFERENCES shop.local_users(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE shop.demo_marketplace_checkout_orders (
 checkout_id uuid NOT NULL REFERENCES shop.demo_marketplace_checkouts(id) ON DELETE CASCADE,
 order_id uuid PRIMARY KEY REFERENCES shop.demo_commerce_orders(id) ON DELETE CASCADE,
 position integer NOT NULL CHECK (position BETWEEN 1 AND 10),
 UNIQUE (checkout_id,position)
);
ALTER TABLE shop.demo_marketplace_checkouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.demo_marketplace_checkout_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.demo_marketplace_checkouts,shop.demo_marketplace_checkout_orders FROM PUBLIC,eshop_public_app;
CREATE INDEX demo_marketplace_buyer ON shop.demo_marketplace_checkouts(buyer_id);

CREATE FUNCTION shop.demo_marketplace_checkout(p_action text,p_id uuid,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE
 actor uuid:=shop.storefront_actor();
 b shop.demo_marketplace_checkouts%ROWTYPE;
 o shop.demo_commerce_orders%ROWTYPE;
 row_child record;
 entry record;
 data jsonb;
 response jsonb;
 result_orders jsonb;
 target uuid;
 total_amount integer;
 expiry timestamptz;
 retry_at timestamptz;
 group_status text;
 pay_state text;
BEGIN
 IF actor IS NULL OR NOT EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=actor AND NOT u.blocked)
  THEN RETURN jsonb_build_object('error','unauthorized'); END IF;
 IF p_id IS NULL THEN RETURN jsonb_build_object('error','invalid'); END IF;
 IF p_action='parent' THEN
  SELECT m.checkout_id INTO target FROM shop.demo_marketplace_checkout_orders m
   JOIN shop.demo_marketplace_checkouts x ON x.id=m.checkout_id AND x.buyer_id=actor
   WHERE m.order_id=p_id;
  RETURN jsonb_build_object('checkoutId',target);
 END IF;
 -- Every group write is serialized before any child or stock lock.
 IF p_action IN ('create','pay','cancel') THEN
  PERFORM pg_advisory_xact_lock(hashtextextended('easyshop:marketplace-checkout:'||p_id::text,0));
 END IF;
 SELECT * INTO b FROM shop.demo_marketplace_checkouts x WHERE x.id=p_id;
 IF FOUND THEN
  IF b.buyer_id<>actor THEN RETURN jsonb_build_object('error','not_found'); END IF;
 ELSIF p_action='create' THEN
  IF jsonb_typeof(p_data->'groups') IS DISTINCT FROM 'array' OR
   jsonb_array_length(p_data->'groups') NOT BETWEEN 2 AND 10 OR
   pg_column_size(p_data)>60000 OR
   (SELECT count(DISTINCT j.v->>'storeId') FROM jsonb_array_elements(p_data->'groups') j(v))
     <>jsonb_array_length(p_data->'groups') OR
   coalesce(p_data->>'outcome','') NOT IN ('approve','decline','delay')
   THEN RETURN jsonb_build_object('error','invalid'); END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('easyshop:demo-order:'||p_id::text,0));
  IF EXISTS(SELECT 1 FROM shop.demo_commerce_orders x WHERE x.id=p_id)
   THEN RETURN jsonb_build_object('error','conflict'); END IF;
  -- The nested transaction rolls back every insertion if any store cannot reserve.
  BEGIN
   INSERT INTO shop.demo_marketplace_checkouts(id,buyer_id) VALUES(p_id,actor) RETURNING * INTO b;
   FOR entry IN SELECT v,n FROM jsonb_array_elements(p_data->'groups') WITH ORDINALITY AS j(v,n) LOOP
    target:=gen_random_uuid();
    data:=entry.v||jsonb_build_object('outcome',p_data->>'outcome');
    response:=shop.demo_commerce_settlement('create',target,data);
    IF response?'error' THEN
     RAISE EXCEPTION USING ERRCODE='PT409',MESSAGE=response->>'error';
    END IF;
    INSERT INTO shop.demo_marketplace_checkout_orders(checkout_id,order_id,position) VALUES(p_id,target,entry.n);
   END LOOP;
   SELECT min(t.held_until) INTO expiry FROM shop.demo_commerce_orders t
     JOIN shop.demo_marketplace_checkout_orders m ON m.order_id=t.id WHERE m.checkout_id=p_id;
   UPDATE shop.demo_commerce_orders t SET held_until=expiry FROM shop.demo_marketplace_checkout_orders m
    WHERE m.checkout_id=p_id AND m.order_id=t.id;
  EXCEPTION WHEN SQLSTATE 'PT409' THEN RETURN jsonb_build_object('error',SQLERRM);
  END;
 ELSE
  RETURN jsonb_build_object('missing',true);
 END IF;

 IF p_action IN ('pay','cancel') THEN
  -- Same ordering for all pay/cancel submissions. Expiry is all-or-nothing even
  -- if it passes during an individual stock lock.
  PERFORM 1 FROM shop.demo_commerce_orders t JOIN shop.demo_marketplace_checkout_orders m ON m.order_id=t.id
    WHERE m.checkout_id=p_id ORDER BY m.position FOR UPDATE OF t;
  SELECT min(t.held_until),max(t.check_after) INTO expiry,retry_at FROM shop.demo_commerce_orders t
    JOIN shop.demo_marketplace_checkout_orders m ON m.order_id=t.id WHERE m.checkout_id=p_id;
  BEGIN
   FOR row_child IN SELECT t.* FROM shop.demo_commerce_orders t
     JOIN shop.demo_marketplace_checkout_orders m ON m.order_id=t.id WHERE m.checkout_id=p_id ORDER BY m.position LOOP
    IF p_action='pay' AND row_child.payment_status='processing' AND retry_at>clock_timestamp() AND expiry>clock_timestamp() THEN
     CONTINUE;
    END IF;
    response:=shop.demo_commerce_settlement(p_action,row_child.id,'{}'::jsonb);
    IF response?'error' THEN RAISE EXCEPTION USING ERRCODE='PT409',MESSAGE=response->>'error'; END IF;
    IF p_action='pay' THEN
     pay_state:=response->'order'->>'paymentStatus';
     IF pay_state IN ('partially_refunded','refunded') THEN pay_state:='paid'; END IF;
     IF group_status IS NOT NULL AND group_status<>pay_state THEN RAISE EXCEPTION USING ERRCODE='PT410',MESSAGE='expired'; END IF;
     group_status:=pay_state;
    END IF;
   END LOOP;
  EXCEPTION
   WHEN SQLSTATE 'PT409' THEN RETURN jsonb_build_object('error',SQLERRM);
   WHEN SQLSTATE 'PT410' THEN
    IF expiry>clock_timestamp() THEN RETURN jsonb_build_object('error','conflict'); END IF;
    -- The pay subtransaction has rolled back; expire all without a capture.
    UPDATE shop.demo_commerce_orders t SET payment_status='expired',updated_at=clock_timestamp(),check_after=NULL
     FROM shop.demo_marketplace_checkout_orders m WHERE m.checkout_id=p_id AND m.order_id=t.id AND t.payment_status IN ('pending','processing');
    INSERT INTO shop.demo_commerce_events(order_id,kind,actor_role)
     SELECT m.order_id,'payment_expired','system' FROM shop.demo_marketplace_checkout_orders m WHERE m.checkout_id=p_id;
  END;
 END IF;

 SELECT jsonb_agg(jsonb_build_object('id',t.id,'storeId',t.store_id,'storeName',coalesce(s.name,''),
    'totalMinor',(t.quote->>'totalMinor')::int,'paymentStatus',CASE WHEN t.payment_status IN ('pending','processing')
       AND t.held_until<=statement_timestamp() THEN 'expired' ELSE t.payment_status END,
    'firstItemTitle',t.quote->'items'->0->>'title') ORDER BY m.position),
   sum((t.quote->>'totalMinor')::int)::int, min(t.held_until),
   CASE WHEN bool_and(t.payment_status IN ('paid','partially_refunded','refunded')) THEN 'paid'
    WHEN bool_and(t.payment_status='declined') THEN 'declined'
    WHEN bool_and(t.payment_status='expired' OR (t.payment_status IN ('pending','processing') AND t.held_until<=clock_timestamp())) THEN 'expired'
    WHEN bool_or(t.payment_status='processing') THEN 'processing' ELSE 'pending' END
 INTO result_orders,total_amount,expiry,group_status
 FROM shop.demo_marketplace_checkout_orders m JOIN shop.demo_commerce_orders t ON t.id=m.order_id
 LEFT JOIN shop.seller_stores s ON s.id=t.store_id WHERE m.checkout_id=p_id;
 IF result_orders IS NULL THEN RETURN jsonb_build_object('error','not_found'); END IF;
 RETURN jsonb_build_object('mode','demo','viewer','buyer','order',jsonb_build_object(
   'id',b.id,'kind','marketplace_batch','role','buyer','currency','GEL','createdAt',b.created_at,
   'paymentStatus',group_status,'expiresAt',expiry,'totalMinor',total_amount,'children',result_orders));
END;
$$;
REVOKE ALL ON FUNCTION shop.demo_marketplace_checkout(text,uuid,jsonb) FROM PUBLIC,eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.demo_marketplace_checkout(text,uuid,jsonb) TO eshop_public_app;
COMMIT;
