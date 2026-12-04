BEGIN;
ALTER TABLE shop.demo_commerce_returns ADD COLUMN line_items jsonb CHECK(line_items IS NULL OR jsonb_typeof(line_items)='array');
ALTER TABLE shop.demo_commerce_returns ADD COLUMN shipping_refund_minor integer NOT NULL DEFAULT 0 CHECK(shipping_refund_minor>=0);

-- Allocate paid merchandise in minor units. Calculating differences of
-- cumulative floors keeps the total exact over split refunds and rounding.
CREATE FUNCTION shop.demo_commerce_line_calc(o shop.demo_commerce_orders, selection jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $$
DECLARE
 row_item record;
 item_count integer:=jsonb_array_length(o.quote->'items');
 subtotal bigint:=(o.quote->>'subtotalMinor')::bigint;
 net_goods bigint:=(o.quote->>'totalMinor')::bigint-(o.quote->>'shippingMinor')::bigint;
 gross_before bigint:=0;
 gross_line bigint;
 net_line bigint;
 qty integer;
 used integer;
 requested integer;
 amount bigint;
 ship integer;
 total bigint:=0;
 all_items boolean:=true;
 legacy boolean;
 has_pending boolean;
 available jsonb:='[]';
 result_lines jsonb:='[]';
BEGIN
 SELECT EXISTS(SELECT 1 FROM shop.demo_commerce_returns WHERE order_id=o.id AND status='approved' AND line_items IS NULL),
        EXISTS(SELECT 1 FROM shop.demo_commerce_returns WHERE order_id=o.id AND status='pending')
 INTO legacy,has_pending;
 IF selection IS NOT NULL THEN
  IF legacy THEN RETURN jsonb_build_object('error','legacy_amount_refund'); END IF;
  IF has_pending THEN RETURN jsonb_build_object('error','return_pending'); END IF;
  IF o.payment_status NOT IN ('paid','partially_refunded') THEN RETURN jsonb_build_object('error','conflict'); END IF;
  IF jsonb_typeof(selection)<>'array' THEN RETURN jsonb_build_object('error','invalid'); END IF;
  IF jsonb_array_length(selection) NOT BETWEEN 1 AND item_count THEN RETURN jsonb_build_object('error','invalid'); END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(selection) l(v)
   WHERE (l.v->>'line') IS NULL OR jsonb_typeof(l.v->'line') IS DISTINCT FROM 'number' OR l.v->>'line' !~ '^[0-9]$'
    OR (l.v->>'quantity') IS NULL OR jsonb_typeof(l.v->'quantity') IS DISTINCT FROM 'number' OR l.v->>'quantity' !~ '^[1-9][0-9]{0,5}$')
  THEN RETURN jsonb_build_object('error','invalid'); END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(selection) l(v) WHERE (l.v->>'line')::int>=item_count)
   OR (SELECT count(DISTINCT l.v->>'line') FROM jsonb_array_elements(selection) l(v))<>jsonb_array_length(selection)
  THEN RETURN jsonb_build_object('error','invalid'); END IF;
 END IF;
 FOR row_item IN SELECT i.v AS item,i.n::int-1 AS pos FROM jsonb_array_elements(o.quote->'items') WITH ORDINALITY AS i(v,n) LOOP
  qty:=(row_item.item->>'quantity')::int;
  gross_line:=(row_item.item->>'unitMinor')::bigint*qty;
  net_line:=net_goods*(gross_before+gross_line)/subtotal-net_goods*gross_before/subtotal;
  gross_before:=gross_before+gross_line;
  SELECT coalesce(sum((l.v->>'quantity')::int),0) INTO used
  FROM shop.demo_commerce_returns r CROSS JOIN LATERAL jsonb_array_elements(r.line_items) l(v)
  WHERE r.order_id=o.id AND r.status='approved' AND (l.v->>'line')::int=row_item.pos;
  IF qty>used THEN available:=available||jsonb_build_array(jsonb_build_object('line',row_item.pos,'quantity',qty-used)); END IF;
  IF selection IS NULL THEN CONTINUE; END IF;
  SELECT coalesce((SELECT (l.v->>'quantity')::int FROM jsonb_array_elements(selection) l(v) WHERE (l.v->>'line')::int=row_item.pos),0) INTO requested;
  IF requested>qty-used THEN RETURN jsonb_build_object('error','return_quantity'); END IF;
  IF requested+used<>qty THEN all_items:=false; END IF;
  IF requested=0 THEN CONTINUE; END IF;
  amount:=net_line*(used+requested)/qty-net_line*used/qty;
  total:=total+amount;
  result_lines:=result_lines||jsonb_build_array(jsonb_build_object('line',row_item.pos,'title',row_item.item->>'title','quantity',requested,'amountMinor',amount));
 END LOOP;
 IF selection IS NULL THEN
  RETURN jsonb_build_object('canRequest',NOT legacy AND NOT has_pending AND o.payment_status IN ('paid','partially_refunded') AND available<>'[]','available',available)
   || CASE WHEN legacy THEN jsonb_build_object('reason','legacy_amount_refund') ELSE '{}' END;
 END IF;
 ship:=CASE WHEN all_items THEN (o.quote->>'shippingMinor')::int ELSE 0 END;
 total:=total+ship;
 IF total<=0 THEN RETURN jsonb_build_object('error','return_no_amount'); END IF;
 IF total>(o.quote->>'totalMinor')::bigint-o.refunded_minor THEN RETURN jsonb_build_object('error','conflict'); END IF;
 RETURN jsonb_build_object('token',md5(jsonb_build_array(o.id,o.refunded_minor,ship,result_lines)::text),'amountMinor',total,'shippingMinor',ship,'lines',result_lines);
END;
$$;
REVOKE ALL ON FUNCTION shop.demo_commerce_line_calc(shop.demo_commerce_orders,jsonb) FROM PUBLIC,eshop_public_app;

CREATE FUNCTION shop.demo_commerce_lines(p_action text,p_order uuid,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE
 response jsonb;
 quote_result jsonb;
 return_rows jsonb;
 reasons text;
 row_order shop.demo_commerce_orders%ROWTYPE;
 new_order boolean:=false;
 days_min integer;
 days_max integer;
BEGIN
 IF p_action='return' THEN RETURN jsonb_build_object('error','invalid'); END IF;
 IF p_action IN ('return_quote','return_lines') THEN
  response:=shop.demo_commerce_workflow('get',p_order,jsonb_build_object('role','buyer'));
  IF response?'error' THEN RETURN response; END IF;
  -- Same row lock as refund approval and order status changes.
  SELECT o.* INTO row_order FROM shop.demo_commerce_orders o WHERE o.id=p_order AND o.buyer_id=shop.storefront_actor() FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','not_found'); END IF;
  IF p_data->'lines' IS NULL OR jsonb_typeof(p_data->'lines') IS DISTINCT FROM 'array' THEN RETURN jsonb_build_object('error','invalid'); END IF;
  quote_result:=shop.demo_commerce_line_calc(row_order,p_data->'lines');
  IF quote_result?'error' THEN RETURN quote_result; END IF;
  IF p_action='return_quote' THEN RETURN jsonb_build_object('mode','demo','quote',quote_result); END IF;
  IF p_data->>'expected' IS DISTINCT FROM quote_result->>'token' THEN RETURN jsonb_build_object('error','return_quote_changed'); END IF;
  reasons:=btrim(coalesce(p_data->>'reason',''));
  response:=shop.demo_commerce_workflow('return',p_order,jsonb_build_object('role','buyer','reason',reasons,'amountMinor',quote_result->'amountMinor'));
  IF response?'error' THEN RETURN response; END IF;
  UPDATE shop.demo_commerce_returns SET line_items=quote_result->'lines',shipping_refund_minor=(quote_result->>'shippingMinor')::int WHERE order_id=p_order AND status='pending';
 ELSE
  IF p_action='create' AND p_order IS NOT NULL AND shop.storefront_actor() IS NOT NULL
   AND (p_data->>'minDays') ~ '^(0|[1-9][0-9]?)$' AND (p_data->>'maxDays') ~ '^[1-9][0-9]?$' THEN
   days_min:=(p_data->>'minDays')::int; days_max:=(p_data->>'maxDays')::int;
   IF days_max BETWEEN greatest(1,days_min) AND 30 AND (days_min>=1 OR p_data->>'delivery'='pickup' AND days_max=1) THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('easyshop:demo-order:'||p_order::text,0));
    new_order:=NOT EXISTS(SELECT 1 FROM shop.demo_commerce_orders WHERE id=p_order);
   END IF;
  END IF;
  response:=shop.demo_commerce_workflow(p_action,p_order,p_data);
  IF new_order AND response?'order' THEN
   UPDATE shop.demo_commerce_orders
   SET quote=quote||jsonb_build_object('minDays',days_min,'maxDays',days_max)
   WHERE id=p_order AND buyer_id=shop.storefront_actor() AND NOT quote?'minDays' AND NOT quote?'maxDays';
   response:=shop.demo_commerce_workflow('get',p_order,jsonb_build_object('role','buyer'));
  END IF;
 END IF;
 IF response?'order' THEN
  IF p_action NOT IN ('return_quote','return_lines') THEN
   SELECT o.* INTO row_order FROM shop.demo_commerce_orders o WHERE o.id=p_order;
  END IF;
  IF response->'order'->>'role'='buyer' THEN
   response:=jsonb_set(response,'{order,returnLineEligibility}',shop.demo_commerce_line_calc(row_order,NULL),true);
  END IF;
  SELECT coalesce(jsonb_agg(a.v ||
    CASE WHEN r.line_items IS NOT NULL THEN jsonb_build_object('lines',r.line_items,'shippingMinor',r.shipping_refund_minor) ELSE '{}'::jsonb END ORDER BY a.seq),'[]'::jsonb)
   INTO return_rows FROM jsonb_array_elements(response->'order'->'returns') WITH ORDINALITY AS a(v,seq)
   LEFT JOIN shop.demo_commerce_returns r ON r.id=(a.v->>'id')::uuid AND r.order_id=p_order;
  response:=jsonb_set(response,'{order,returns}',return_rows,true);
 END IF;
 RETURN response;
END;
$$;
REVOKE ALL ON FUNCTION shop.demo_commerce_lines(text,uuid,jsonb) FROM PUBLIC,eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.demo_commerce_lines(text,uuid,jsonb) TO eshop_public_app;
COMMIT;

