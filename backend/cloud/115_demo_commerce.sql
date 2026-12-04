-- Demo stores, ledger, messages and reservations never update the live order,
-- rewards, inventory, fulfillment, credit, notification or finance tables.
BEGIN;
CREATE TABLE shop.demo_commerce_orders (
 id uuid PRIMARY KEY,
 buyer_id uuid NOT NULL REFERENCES shop.local_users(id) ON DELETE CASCADE,
 store_id uuid NOT NULL,
 quote jsonb NOT NULL,
 test_outcome text NOT NULL CHECK(test_outcome IN ('approve','decline','delay')),
 payment_status text NOT NULL DEFAULT 'pending' CHECK(payment_status IN ('pending','processing','paid','declined','expired','partially_refunded','refunded')),
 fulfillment_status text NOT NULL DEFAULT 'unfulfilled' CHECK(fulfillment_status IN ('unfulfilled','preparing','shipped','delivered')),
 held_until timestamptz NOT NULL,
 check_after timestamptz,
 created_at timestamptz NOT NULL,
 updated_at timestamptz NOT NULL,
 tracking text,
 refunded_minor integer NOT NULL DEFAULT 0 CHECK(refunded_minor>=0),
 points integer NOT NULL DEFAULT 0 CHECK(points>=0),
 demo_credit_used_minor integer NOT NULL DEFAULT 0 CHECK(demo_credit_used_minor>=0),
 demo_fee_minor integer NOT NULL DEFAULT 0 CHECK(demo_fee_minor>=0)
);
CREATE INDEX demo_commerce_buyer_idx ON shop.demo_commerce_orders (buyer_id,created_at DESC,id DESC);
CREATE INDEX demo_commerce_store_idx ON shop.demo_commerce_orders (store_id,created_at DESC,id DESC);
CREATE INDEX demo_commerce_time_idx ON shop.demo_commerce_orders (created_at DESC,id DESC);

CREATE TABLE shop.demo_commerce_holds (
 order_id uuid NOT NULL REFERENCES shop.demo_commerce_orders(id) ON DELETE CASCADE,
 stock_key text NOT NULL CHECK(length(stock_key) BETWEEN 1 AND 200),
 quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 1000000),
 PRIMARY KEY (stock_key,order_id)
);
CREATE INDEX demo_commerce_holds_order_idx ON shop.demo_commerce_holds(order_id);

CREATE TABLE shop.demo_commerce_events (
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 order_id uuid NOT NULL REFERENCES shop.demo_commerce_orders(id) ON DELETE CASCADE,
 kind text NOT NULL,
 at timestamptz NOT NULL DEFAULT clock_timestamp(),
 actor_role text NOT NULL CHECK(actor_role IN ('system','buyer','seller','admin')),
 body text,
 tracking text
);
CREATE INDEX demo_commerce_events_order_idx ON shop.demo_commerce_events(order_id,seq DESC);

CREATE TABLE shop.demo_commerce_returns (
 id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
 order_id uuid NOT NULL REFERENCES shop.demo_commerce_orders(id) ON DELETE CASCADE,
 amount_minor integer NOT NULL CHECK(amount_minor>0),
 reason text NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 resolved_at timestamptz,
 resolution text
);
CREATE INDEX demo_commerce_returns_order_idx ON shop.demo_commerce_returns(order_id,created_at DESC,id);
CREATE UNIQUE INDEX demo_commerce_one_open_return_idx ON shop.demo_commerce_returns(order_id) WHERE status='pending';

CREATE TABLE shop.demo_commerce_ledger (
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 order_id uuid NOT NULL REFERENCES shop.demo_commerce_orders(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('capture','refund','points','credit','fee')),
 source text NOT NULL,
 delta integer NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(order_id,kind,source)
);
CREATE INDEX demo_commerce_ledger_order_idx ON shop.demo_commerce_ledger(order_id,seq);

ALTER TABLE shop.demo_commerce_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.demo_commerce_holds ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.demo_commerce_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.demo_commerce_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.demo_commerce_ledger ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.demo_commerce_orders,shop.demo_commerce_holds,shop.demo_commerce_events,shop.demo_commerce_returns,shop.demo_commerce_ledger FROM PUBLIC,eshop_public_app;
REVOKE ALL ON SEQUENCE shop.demo_commerce_events_seq_seq,shop.demo_commerce_ledger_seq_seq FROM PUBLIC,eshop_public_app;

-- This helper is not executable by the runtime. Only demo_commerce_action can
-- authorize a viewer before passing a row here.
CREATE FUNCTION shop.demo_commerce_view(o shop.demo_commerce_orders, detailed boolean, viewer text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$
 SELECT (o.quote-'stock') || jsonb_build_object(
   'id',o.id,'role',viewer,
   'paymentStatus',CASE WHEN o.payment_status IN ('pending','processing') AND o.held_until<=statement_timestamp() THEN 'expired' ELSE o.payment_status END,
   'fulfillmentStatus',o.fulfillment_status,'expiresAt',o.held_until,'retryAfter',o.check_after,
   'createdAt',o.created_at,'updatedAt',o.updated_at,'tracking',o.tracking,'refundedMinor',o.refunded_minor,
   'points',o.points,'creditUsedMinor',o.demo_credit_used_minor,'feeMinor',o.demo_fee_minor,
   'pendingReturn',EXISTS(SELECT 1 FROM shop.demo_commerce_returns r WHERE r.order_id=o.id AND r.status='pending')
 ) || CASE WHEN detailed THEN jsonb_build_object(
  'events',coalesce((SELECT jsonb_agg(jsonb_build_object('id',x.seq,'kind',x.kind,'at',x.at,'text',x.body,'role',x.actor_role,'tracking',x.tracking) ORDER BY x.seq)
   FROM (SELECT * FROM shop.demo_commerce_events e WHERE e.order_id=o.id ORDER BY e.seq DESC LIMIT 200) x),'[]'::jsonb),
  'returns',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'amountMinor',r.amount_minor,'reason',r.reason,'status',r.status,'createdAt',r.created_at,'resolvedAt',r.resolved_at,'resolution',r.resolution)
    ORDER BY r.created_at DESC,r.id) FROM shop.demo_commerce_returns r WHERE r.order_id=o.id),'[]'::jsonb),
  'ledger',coalesce((SELECT jsonb_agg(jsonb_build_object('kind',l.kind,'delta',l.delta,'at',l.created_at) ORDER BY l.seq)
    FROM shop.demo_commerce_ledger l WHERE l.order_id=o.id),'[]'::jsonb)
 ) ELSE '{}'::jsonb END
$$;
REVOKE ALL ON FUNCTION shop.demo_commerce_view(shop.demo_commerce_orders,boolean,text) FROM PUBLIC,eshop_public_app;

CREATE FUNCTION shop.demo_commerce_action(p_action text,p_order uuid,p_data jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE
 a uuid:=shop.storefront_actor();
 founder boolean;
 seller boolean;
 buyer boolean;
 requested_role text;
 viewer text;
 o shop.demo_commerce_orders%ROWTYPE;
 r shop.demo_commerce_returns%ROWTYPE;
 ts timestamptz:=clock_timestamp();
 data jsonb:=coalesce(p_data,'{}'::jsonb);
 quote_snapshot jsonb;
 sale_store uuid;
 line record;
 return_id uuid;
 list_before timestamptz;
 list_before_id uuid;
 view_orders jsonb;
 balance jsonb;
 next_cursor jsonb;
 total_minor integer;
 subtotal_minor integer;
 shipping_minor integer;
 discount_minor integer;
 credit_minor integer;
 amount_minor integer;
 purchased_minor integer;
 new_points integer;
 new_fee integer;
 new_credit integer;
 held_qty bigint;
 outcome text;
 next_status text;
 body text;
 tracking_code text;
 decision text;
BEGIN
 IF a IS NULL OR NOT EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=a AND NOT u.blocked) THEN
  RETURN jsonb_build_object('error','unauthorized');
 END IF;
 IF jsonb_typeof(data)<>'object' OR p_action IS NULL THEN RETURN jsonb_build_object('error','invalid'); END IF;
 founder:=shop.storefront_founder(a);

 IF p_action='list' AND p_order IS NULL THEN
  viewer:=coalesce(data->>'role','buyer');
  IF viewer NOT IN ('buyer','seller','admin') THEN RETURN jsonb_build_object('error','invalid'); END IF;
  IF (viewer='admin' AND NOT founder) OR (viewer='seller' AND NOT EXISTS(SELECT 1 FROM shop.seller_stores s WHERE s.owner_id=a AND s.status='approved')) THEN
   RETURN jsonb_build_object('error','forbidden');
  END IF;
  IF (data->>'before' IS NULL)<>(data->>'beforeId' IS NULL) THEN RETURN jsonb_build_object('error','invalid'); END IF;
  BEGIN list_before:=(data->>'before')::timestamptz;list_before_id:=(data->>'beforeId')::uuid;
  EXCEPTION WHEN data_exception THEN RETURN jsonb_build_object('error','invalid'); END;
  WITH scope AS MATERIALIZED (
   SELECT t.* FROM shop.demo_commerce_orders t
   WHERE (viewer='buyer' AND t.buyer_id=a) OR (viewer='admin' AND founder)
    OR (viewer='seller' AND t.payment_status IN ('paid','partially_refunded','refunded') AND EXISTS(
     SELECT 1 FROM shop.seller_stores s WHERE s.id=t.store_id AND s.owner_id=a AND s.status='approved'))
  ), page AS MATERIALIZED (
   SELECT t.* FROM scope t WHERE list_before IS NULL OR (t.created_at,t.id)<(list_before,list_before_id)
   ORDER BY t.created_at DESC,t.id DESC LIMIT 41
  ), visible AS MATERIALIZED (SELECT * FROM page LIMIT 40)
  SELECT
   coalesce((SELECT jsonb_agg(shop.demo_commerce_view(v,false,viewer) ORDER BY v.created_at DESC,v.id DESC) FROM visible v),'[]'::jsonb),
   (SELECT jsonb_build_object('before',to_char(x.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),'beforeId',x.id) FROM visible x
     WHERE (SELECT count(*) FROM page)>40 ORDER BY x.created_at,x.id LIMIT 1),
   (SELECT jsonb_build_object(
    'capturedMinor',coalesce(sum((t.quote->>'totalMinor')::integer) FILTER (WHERE t.payment_status IN ('paid','partially_refunded','refunded')),0),
    'refundedMinor',coalesce(sum(t.refunded_minor),0),
    'feeMinor',coalesce(sum(t.demo_fee_minor),0),'creditMinor',coalesce(sum(t.demo_credit_used_minor),0),
    'sellerBalanceMinor',coalesce(sum(greatest(0,(t.quote->>'totalMinor')::integer-t.refunded_minor-t.demo_fee_minor)) FILTER
      (WHERE t.fulfillment_status='delivered' AND t.payment_status IN ('paid','partially_refunded','refunded')),0),
    'points',coalesce(sum(t.points),0)
   ) FROM scope t)
  INTO view_orders,next_cursor,balance;
  RETURN jsonb_build_object('mode','demo','orders',view_orders,'finance',balance,'next',next_cursor);
 END IF;

 IF p_order IS NULL THEN RETURN jsonb_build_object('error','invalid'); END IF;
 IF p_action='create' THEN
  -- Same-order retries must not allocate another hold. Never return another
  -- actor's data even if they happen to supply the same UUID.
  PERFORM pg_advisory_xact_lock(hashtextextended('easyshop:demo-order:'||p_order::text,0));
  SELECT t.* INTO o FROM shop.demo_commerce_orders t WHERE t.id=p_order;
  IF FOUND THEN
   IF o.buyer_id<>a THEN RETURN jsonb_build_object('error','conflict'); END IF;
   RETURN jsonb_build_object('mode','demo','order',shop.demo_commerce_view(o,true,'buyer'),'viewer','buyer');
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('easyshop:demo-order-actor:'||a::text,0));
  IF (SELECT count(*) FROM shop.demo_commerce_orders t WHERE t.buyer_id=a)>=250 OR
   (SELECT count(*) FROM shop.demo_commerce_orders t WHERE t.buyer_id=a AND t.held_until>ts AND t.payment_status IN ('pending','processing'))>=10
   THEN RETURN jsonb_build_object('error','limit'); END IF;

  BEGIN
   sale_store:=(data->>'storeId')::uuid;
   total_minor:=(data->>'totalMinor')::integer;subtotal_minor:=(data->>'subtotalMinor')::integer;
   shipping_minor:=(data->>'shippingMinor')::integer;
   discount_minor:=coalesce((data->>'discountMinor')::integer,0);
   credit_minor:=coalesce((data->>'creditMinor')::integer,0);
   outcome:=data->>'outcome';
   IF total_minor IS NULL OR total_minor NOT BETWEEN 1 AND 10000000 OR subtotal_minor IS NULL OR subtotal_minor NOT BETWEEN 1 AND 10000000
    OR shipping_minor IS NULL OR shipping_minor NOT BETWEEN 0 AND 10000000 OR discount_minor NOT BETWEEN 0 AND subtotal_minor
    OR credit_minor NOT BETWEEN 0 AND subtotal_minor-discount_minor
    OR total_minor<>subtotal_minor+shipping_minor-discount_minor-credit_minor OR outcome IS NULL OR outcome NOT IN ('approve','decline','delay')
    OR data->>'currency' IS DISTINCT FROM 'GEL' OR coalesce(data->>'delivery','') NOT IN ('pickup','courier')
    OR length(coalesce(data->>'city',''))>80 OR (data->>'delivery'='courier' AND length(btrim(coalesce(data->>'city','')))=0)
    OR pg_column_size(data)>60000
    OR jsonb_typeof(data->'items') IS DISTINCT FROM 'array' OR jsonb_typeof(data->'stock') IS DISTINCT FROM 'array'
    THEN RETURN jsonb_build_object('error','invalid'); END IF;
   IF jsonb_array_length(data->'items') NOT BETWEEN 1 AND 10 OR jsonb_array_length(data->'stock') NOT BETWEEN 1 AND 20
    THEN RETURN jsonb_build_object('error','invalid'); END IF;
   IF (SELECT sum(x.quantity::bigint*x."unitMinor") FROM jsonb_to_recordset(data->'items') AS x(quantity int,"unitMinor" int)) IS DISTINCT FROM subtotal_minor::bigint
    OR EXISTS (SELECT 1 FROM jsonb_to_recordset(data->'items') AS x(id text,title text,quantity int,"unitMinor" int)
      WHERE x.id IS NULL OR length(x.id) NOT BETWEEN 1 AND 160 OR x.title IS NULL OR length(x.title) NOT BETWEEN 1 AND 400
        OR x.quantity IS NULL OR x.quantity NOT BETWEEN 1 AND 1000000 OR x."unitMinor" IS NULL OR x."unitMinor" NOT BETWEEN 0 AND 10000000)
    THEN RETURN jsonb_build_object('error','invalid'); END IF;
   IF EXISTS(SELECT 1 FROM jsonb_to_recordset(data->'stock') AS x(key text,available int,quantity int)
     WHERE x.key IS NULL OR length(x.key) NOT BETWEEN 1 AND 200 OR x.available IS NULL OR x.available NOT BETWEEN 0 AND 1000000
      OR x.quantity IS NULL OR x.quantity NOT BETWEEN 1 AND 1000000)
    OR (SELECT sum(x.quantity::bigint) FROM jsonb_to_recordset(data->'stock') AS x(quantity int)) NOT BETWEEN
       (SELECT sum(x.quantity::bigint) FROM jsonb_to_recordset(data->'items') AS x(quantity int)) AND
       (SELECT 2*sum(x.quantity::bigint) FROM jsonb_to_recordset(data->'items') AS x(quantity int))
    THEN RETURN jsonb_build_object('error','invalid'); END IF;
  EXCEPTION WHEN data_exception THEN RETURN jsonb_build_object('error','invalid'); END;

  IF NOT EXISTS(SELECT 1 FROM shop.seller_stores s
   JOIN shop.local_users u ON u.id=s.owner_id AND NOT u.blocked WHERE s.id=sale_store AND s.status='approved')
   THEN RETURN jsonb_build_object('error','store_unavailable'); END IF;

  -- Key order is stable across concurrent multi-item reservations.
  FOR line IN SELECT x.key, min(x.available) AS available,sum(x.quantity) AS quantity
   FROM jsonb_to_recordset(data->'stock') AS x(key text,available int,quantity int) GROUP BY x.key ORDER BY x.key COLLATE "C"
  LOOP
   PERFORM pg_advisory_xact_lock(hashtextextended('easyshop:demo-stock:'||line.key,0));
   SELECT coalesce(sum(h.quantity),0) INTO held_qty FROM shop.demo_commerce_holds h
    JOIN shop.demo_commerce_orders t ON t.id=h.order_id
    WHERE h.stock_key=line.key AND (t.payment_status IN ('paid','partially_refunded') OR
      (t.payment_status IN ('pending','processing') AND t.held_until>clock_timestamp()));
   IF held_qty+line.quantity>line.available THEN RETURN jsonb_build_object('error','stock_unavailable'); END IF;
  END LOOP;
  quote_snapshot:=jsonb_build_object('items',data->'items','storeId',sale_store,
   'subtotalMinor',subtotal_minor,'shippingMinor',shipping_minor,'discountMinor',discount_minor,'creditMinor',credit_minor,
   'totalMinor',total_minor,'currency','GEL','delivery',data->>'delivery','city',coalesce(data->>'city',''));
  -- Only optional non-sensitive demo labels, no address, phone, card or actor email.
  IF length(coalesce(data->>'coupon','')) BETWEEN 1 AND 40 THEN quote_snapshot:=quote_snapshot||jsonb_build_object('coupon',data->>'coupon'); END IF;
  ts:=clock_timestamp();
  INSERT INTO shop.demo_commerce_orders(id,buyer_id,store_id,quote,test_outcome,held_until,created_at,updated_at)
   VALUES(p_order,a,sale_store,quote_snapshot,outcome,ts+interval '15 minutes',ts,ts) RETURNING * INTO o;
  INSERT INTO shop.demo_commerce_holds(order_id,stock_key,quantity)
   SELECT p_order,x.key,sum(x.quantity)::integer FROM jsonb_to_recordset(data->'stock') AS x(key text,quantity int) GROUP BY x.key;
  INSERT INTO shop.demo_commerce_events(order_id,kind,actor_role) VALUES(p_order,'created','system');
  RETURN jsonb_build_object('mode','demo','order',shop.demo_commerce_view(o,true,'buyer'),'viewer','buyer');
 END IF;

 IF p_action='get' THEN
  SELECT t.* INTO o FROM shop.demo_commerce_orders t WHERE t.id=p_order;
 ELSE
  SELECT t.* INTO o FROM shop.demo_commerce_orders t WHERE t.id=p_order FOR UPDATE;
 END IF;
 IF NOT FOUND THEN RETURN jsonb_build_object('error','not_found'); END IF;
 buyer:=o.buyer_id=a;
 seller:=o.payment_status IN ('paid','partially_refunded','refunded') AND
  EXISTS(SELECT 1 FROM shop.seller_stores s WHERE s.id=o.store_id AND s.owner_id=a AND s.status='approved');
 requested_role:=data->>'role';
 IF requested_role IS NOT NULL AND requested_role NOT IN ('buyer','seller','admin') THEN RETURN jsonb_build_object('error','invalid'); END IF;
 viewer:=CASE
   WHEN requested_role='buyer' AND buyer THEN 'buyer'
   WHEN requested_role='seller' AND seller THEN 'seller'
   WHEN requested_role='admin' AND founder THEN 'admin'
   WHEN requested_role IS NOT NULL THEN NULL
   WHEN p_action='refund' AND founder THEN 'admin'
   WHEN p_action='fulfill' AND data->>'status' IN ('preparing','shipped') AND seller THEN 'seller'
   WHEN p_action='fulfill' AND data->>'status' IN ('preparing','shipped') AND founder THEN 'admin'
   WHEN buyer THEN 'buyer'
   WHEN founder THEN 'admin'
   WHEN seller THEN 'seller'
   ELSE NULL END;
 IF viewer IS NULL THEN RETURN jsonb_build_object('error','not_found'); END IF;
 total_minor:=(o.quote->>'totalMinor')::integer;
 subtotal_minor:=(o.quote->>'subtotalMinor')::integer;
 shipping_minor:=(o.quote->>'shippingMinor')::integer;
 discount_minor:=(o.quote->>'discountMinor')::integer;
 credit_minor:=(o.quote->>'creditMinor')::integer;
 purchased_minor:=subtotal_minor-discount_minor-credit_minor;

 CASE p_action
 WHEN 'get' THEN NULL;
 WHEN 'pay' THEN
  IF viewer<>'buyer' THEN RETURN jsonb_build_object('error','forbidden'); END IF;
  IF o.payment_status IN ('pending','processing') THEN
   -- Avoid finalizing a hold during a concurrent reallocation at its expiry.
   FOR line IN SELECT h.stock_key FROM shop.demo_commerce_holds h WHERE h.order_id=o.id ORDER BY h.stock_key COLLATE "C"
   LOOP
    PERFORM pg_advisory_xact_lock(hashtextextended('easyshop:demo-stock:'||line.stock_key,0));
   END LOOP;
   ts:=clock_timestamp();
   IF o.held_until<=ts THEN next_status:='expired';
   ELSIF o.payment_status='processing' AND o.check_after>ts THEN next_status:=NULL;
   ELSIF o.payment_status='pending' AND o.test_outcome='delay' THEN next_status:='processing';
   ELSIF o.test_outcome='decline' THEN next_status:='declined';
   ELSE next_status:='paid';
   END IF;
   IF next_status IS NOT NULL THEN
    new_fee:=CASE WHEN next_status='paid' THEN purchased_minor*5/100 ELSE 0 END;
    new_credit:=CASE WHEN next_status='paid' THEN credit_minor ELSE 0 END;
    UPDATE shop.demo_commerce_orders SET payment_status=next_status,updated_at=ts,
      check_after=CASE WHEN next_status='processing' THEN ts+interval '5 seconds' ELSE NULL END,
      demo_fee_minor=new_fee,demo_credit_used_minor=new_credit
     WHERE id=o.id RETURNING * INTO o;
    INSERT INTO shop.demo_commerce_events(order_id,kind,actor_role) VALUES(o.id,'payment_'||next_status,'system');
    IF next_status='paid' THEN
     INSERT INTO shop.demo_commerce_ledger(order_id,kind,source,delta) VALUES (o.id,'capture','checkout',total_minor),(o.id,'fee','checkout',new_fee);
     IF new_credit>0 THEN INSERT INTO shop.demo_commerce_ledger(order_id,kind,source,delta) VALUES(o.id,'credit','checkout',new_credit); END IF;
    END IF;
   END IF;
  END IF;
 WHEN 'cancel' THEN
  IF viewer<>'buyer' THEN RETURN jsonb_build_object('error','forbidden'); END IF;
  IF o.payment_status='pending' THEN
   UPDATE shop.demo_commerce_orders SET payment_status='expired',updated_at=ts WHERE id=o.id RETURNING * INTO o;
   INSERT INTO shop.demo_commerce_events(order_id,kind,actor_role) VALUES(o.id,'payment_cancelled','buyer');
  ELSIF o.payment_status<>'expired' THEN RETURN jsonb_build_object('error','conflict');
  END IF;
 WHEN 'message' THEN
  body:=btrim(coalesce(data->>'text',''));
  IF o.payment_status NOT IN ('paid','partially_refunded','refunded') THEN RETURN jsonb_build_object('error','conflict'); END IF;
  IF length(body) NOT BETWEEN 1 AND 1200 THEN RETURN jsonb_build_object('error','invalid'); END IF;
  IF (SELECT count(*) FROM shop.demo_commerce_events e WHERE e.order_id=o.id AND e.kind='message')>=180
   THEN RETURN jsonb_build_object('error','limit'); END IF;
  INSERT INTO shop.demo_commerce_events(order_id,kind,actor_role,body) VALUES(o.id,'message',viewer,body);
  UPDATE shop.demo_commerce_orders SET updated_at=ts WHERE id=o.id RETURNING * INTO o;
 WHEN 'fulfill' THEN
  next_status:=data->>'status';
  tracking_code:=nullif(btrim(coalesce(data->>'tracking','')),'');
  IF viewer='buyer' AND next_status IS DISTINCT FROM 'delivered' THEN RETURN jsonb_build_object('error','forbidden'); END IF;
  IF next_status IS NULL OR next_status NOT IN ('preparing','shipped','delivered') OR length(coalesce(tracking_code,''))>80
   OR (tracking_code IS NOT NULL AND (next_status<>'shipped' OR tracking_code!~'^[A-Za-z0-9][A-Za-z0-9_. /-]{0,79}$'))
   THEN RETURN jsonb_build_object('error','invalid'); END IF;
  IF next_status=o.fulfillment_status THEN RETURN jsonb_build_object('mode','demo','order',shop.demo_commerce_view(o,true,viewer),'viewer',viewer); END IF;
  IF o.payment_status NOT IN ('paid','partially_refunded')
   OR NOT ((o.fulfillment_status='unfulfilled' AND next_status='preparing') OR
    (o.fulfillment_status='preparing' AND next_status='shipped') OR (o.fulfillment_status='shipped' AND next_status='delivered'))
   THEN RETURN jsonb_build_object('error','conflict'); END IF;
  IF o.quote->>'delivery'='courier' AND next_status='shipped' AND tracking_code IS NULL THEN RETURN jsonb_build_object('error','tracking_required'); END IF;
  new_points:=CASE WHEN next_status='delivered' THEN greatest(0,purchased_minor-o.refunded_minor)/100 ELSE o.points END;
  UPDATE shop.demo_commerce_orders SET fulfillment_status=next_status,updated_at=ts,points=new_points,tracking=coalesce(tracking_code,tracking)
   WHERE id=o.id RETURNING * INTO o;
  INSERT INTO shop.demo_commerce_events(order_id,kind,actor_role,tracking) VALUES(o.id,'fulfillment_'||next_status,viewer,tracking_code);
  IF new_points>0 AND next_status='delivered' THEN INSERT INTO shop.demo_commerce_ledger(order_id,kind,source,delta) VALUES(o.id,'points','delivery',new_points); END IF;
 WHEN 'return' THEN
  IF viewer<>'buyer' THEN RETURN jsonb_build_object('error','forbidden'); END IF;
  IF o.payment_status NOT IN ('paid','partially_refunded') THEN RETURN jsonb_build_object('error','conflict'); END IF;
  body:=btrim(coalesce(data->>'reason',''));
  BEGIN amount_minor:=(data->>'amountMinor')::integer;
  EXCEPTION WHEN data_exception THEN RETURN jsonb_build_object('error','invalid'); END;
  IF length(body) NOT BETWEEN 3 AND 500 OR amount_minor IS NULL OR amount_minor NOT BETWEEN 1 AND total_minor-o.refunded_minor
   THEN RETURN jsonb_build_object('error','invalid'); END IF;
  IF EXISTS(SELECT 1 FROM shop.demo_commerce_returns v WHERE v.order_id=o.id AND v.status='pending') THEN RETURN jsonb_build_object('error','return_pending'); END IF;
  IF (SELECT count(*) FROM shop.demo_commerce_returns v WHERE v.order_id=o.id)>=20 THEN RETURN jsonb_build_object('error','limit'); END IF;
  INSERT INTO shop.demo_commerce_returns(order_id,amount_minor,reason) VALUES(o.id,amount_minor,body);
  INSERT INTO shop.demo_commerce_events(order_id,kind,actor_role) VALUES(o.id,'return_requested','buyer');
  UPDATE shop.demo_commerce_orders SET updated_at=ts WHERE id=o.id RETURNING * INTO o;
 WHEN 'refund' THEN
  IF viewer<>'admin' THEN RETURN jsonb_build_object('error','forbidden'); END IF;
  body:=btrim(coalesce(data->>'reason','')); decision:=data->>'decision';
  BEGIN return_id:=(data->>'id')::uuid;
  EXCEPTION WHEN data_exception THEN RETURN jsonb_build_object('error','invalid'); END;
  IF return_id IS NULL OR decision IS NULL OR decision NOT IN ('approved','rejected') OR length(body) NOT BETWEEN 3 AND 500
   THEN RETURN jsonb_build_object('error','invalid'); END IF;
  SELECT v.* INTO r FROM shop.demo_commerce_returns v WHERE v.id=return_id AND v.order_id=o.id;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','not_found'); END IF;
  IF r.status=decision THEN RETURN jsonb_build_object('mode','demo','order',shop.demo_commerce_view(o,true,viewer),'viewer',viewer); END IF;
  IF r.status<>'pending' OR o.payment_status NOT IN ('paid','partially_refunded') OR r.amount_minor>total_minor-o.refunded_minor
   THEN RETURN jsonb_build_object('error','conflict'); END IF;
  IF decision='approved' THEN
   amount_minor:=o.refunded_minor+r.amount_minor;
   next_status:=CASE WHEN amount_minor=total_minor THEN 'refunded' ELSE 'partially_refunded' END;
   new_points:=CASE WHEN o.fulfillment_status='delivered' THEN greatest(0,purchased_minor-amount_minor)/100 ELSE 0 END;
   new_fee:=greatest(0,purchased_minor-amount_minor)*5/100;
   new_credit:=CASE WHEN next_status='refunded' THEN 0 ELSE o.demo_credit_used_minor END;
   INSERT INTO shop.demo_commerce_ledger(order_id,kind,source,delta) VALUES(o.id,'refund',r.id::text,-r.amount_minor);
   IF new_points<>o.points THEN INSERT INTO shop.demo_commerce_ledger(order_id,kind,source,delta) VALUES(o.id,'points',r.id::text,new_points-o.points); END IF;
   IF new_fee<>o.demo_fee_minor THEN INSERT INTO shop.demo_commerce_ledger(order_id,kind,source,delta) VALUES(o.id,'fee',r.id::text,new_fee-o.demo_fee_minor); END IF;
   IF new_credit<>o.demo_credit_used_minor THEN INSERT INTO shop.demo_commerce_ledger(order_id,kind,source,delta) VALUES(o.id,'credit',r.id::text,new_credit-o.demo_credit_used_minor); END IF;
   UPDATE shop.demo_commerce_orders SET payment_status=next_status,refunded_minor=amount_minor,points=new_points,
    demo_fee_minor=new_fee,demo_credit_used_minor=new_credit,updated_at=ts WHERE id=o.id RETURNING * INTO o;
  ELSE
   UPDATE shop.demo_commerce_orders SET updated_at=ts WHERE id=o.id RETURNING * INTO o;
  END IF;
  UPDATE shop.demo_commerce_returns SET status=decision,resolution=body,resolved_at=ts WHERE id=r.id;
  INSERT INTO shop.demo_commerce_events(order_id,kind,actor_role) VALUES(o.id,'return_'||decision,'admin');
 ELSE RETURN jsonb_build_object('error','invalid');
 END CASE;
 RETURN jsonb_build_object('mode','demo','order',shop.demo_commerce_view(o,true,viewer),'viewer',viewer);
END
$$;
REVOKE ALL ON FUNCTION shop.demo_commerce_action(text,uuid,jsonb) FROM PUBLIC,eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.demo_commerce_action(text,uuid,jsonb) TO eshop_public_app;
COMMIT;
