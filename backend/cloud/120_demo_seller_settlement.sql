-- A simulation only: no bank provider, balance transfer, or live commerce writes.
BEGIN;
CREATE TABLE shop.demo_seller_settlements (
 order_id uuid PRIMARY KEY REFERENCES shop.demo_commerce_orders(id) ON DELETE CASCADE,
 released_minor integer NOT NULL CHECK (released_minor > 0),
 released_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 released_by uuid NOT NULL
);
ALTER TABLE shop.demo_seller_settlements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.demo_seller_settlements FROM PUBLIC,eshop_public_app;
ALTER TABLE shop.demo_commerce_disputes ADD COLUMN settlement_decision text
 CHECK (settlement_decision IN ('continue','full_refund'));

CREATE FUNCTION shop.demo_seller_settlement_status(o shop.demo_commerce_orders) RETURNS jsonb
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
    ((e.kind='fulfillment_delivered' AND e.actor_role IN ('buyer','admin')) OR e.kind='receipt_confirmed')) AS verified,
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
REVOKE ALL ON FUNCTION shop.demo_seller_settlement_status(shop.demo_commerce_orders) FROM PUBLIC,eshop_public_app;

CREATE FUNCTION shop.demo_commerce_settlement(p_action text,p_order uuid,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE
 response jsonb;
 details jsonb;
 o shop.demo_commerce_orders%ROWTYPE;
 d shop.demo_commerce_disputes%ROWTYPE;
 viewer text;
 why text;
 decision text;
 states jsonb;
 return_id uuid;
BEGIN
 IF p_action IN ('settle_seller','confirm_receipt','adjudicate_dispute') THEN
  viewer:=CASE WHEN p_action='confirm_receipt' THEN 'buyer' ELSE 'admin' END;
  response:=shop.demo_commerce_lines('get',p_order,jsonb_build_object('role',viewer));
  IF response?'error' THEN RETURN response; END IF;
  SELECT t.* INTO o FROM shop.demo_commerce_orders t WHERE t.id=p_order FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','not_found'); END IF;
  details:=shop.demo_seller_settlement_status(o);
  IF p_action='settle_seller' THEN
   IF NOT EXISTS (SELECT 1 FROM shop.demo_seller_settlements s WHERE s.order_id=o.id) THEN
    IF details->>'status'<>'ready' THEN RETURN jsonb_build_object('error','settlement_not_ready'); END IF;
    INSERT INTO shop.demo_seller_settlements(order_id,released_minor,released_by)
     VALUES(o.id,(details->>'sellerMinor')::int,shop.storefront_actor());
    INSERT INTO shop.demo_commerce_events(order_id,kind,actor_role) VALUES(o.id,'seller_settlement_recorded','admin');
    UPDATE shop.demo_commerce_orders SET updated_at=clock_timestamp() WHERE id=o.id;
   END IF;
  ELSIF p_action='confirm_receipt' THEN
   IF (details->>'canConfirmReceipt')::boolean THEN
    INSERT INTO shop.demo_commerce_events(order_id,kind,actor_role) VALUES(o.id,'receipt_confirmed','buyer');
    UPDATE shop.demo_commerce_orders SET updated_at=clock_timestamp() WHERE id=o.id;
   ELSIF o.fulfillment_status<>'delivered' THEN
    RETURN jsonb_build_object('error','conflict');
   END IF;
  ELSE
   why:=btrim(coalesce(p_data->>'reason',''));
   decision:=p_data->>'decision';
   IF length(why) NOT BETWEEN 3 AND 500 OR decision IS NULL OR decision NOT IN ('continue','full_refund')
    THEN RETURN jsonb_build_object('error','invalid'); END IF;
   SELECT t.* INTO d FROM shop.demo_commerce_disputes t WHERE t.order_id=o.id;
   IF NOT FOUND THEN RETURN jsonb_build_object('error','not_found'); END IF;
   IF d.status='resolved' THEN
    IF d.resolution IS DISTINCT FROM why OR d.settlement_decision IS DISTINCT FROM decision
     THEN RETURN jsonb_build_object('error','conflict'); END IF;
   ELSE
    IF decision='full_refund' AND o.payment_status IN ('paid','partially_refunded') THEN
     IF details->>'status'='return_hold' OR EXISTS (
      SELECT 1 FROM shop.demo_commerce_returns r WHERE r.order_id=o.id AND r.status='pending'
     ) THEN RETURN jsonb_build_object('error','return_pending'); END IF;
     INSERT INTO shop.demo_commerce_returns(order_id,amount_minor,reason)
      VALUES(o.id,(o.quote->>'totalMinor')::int-o.refunded_minor,why) RETURNING id INTO return_id;
     response:=shop.demo_commerce_lines('refund',o.id,
      jsonb_build_object('id',return_id,'decision','approved','reason',why));
     IF response?'error' THEN RAISE EXCEPTION 'Demo settlement refund was not saved'; END IF;
    ELSIF decision='full_refund' AND o.payment_status<>'refunded' THEN
     RETURN jsonb_build_object('error','conflict');
    END IF;
    response:=shop.demo_commerce_lines('resolve_dispute',o.id,jsonb_build_object('reason',why));
    IF response?'error' THEN RAISE EXCEPTION 'Demo settlement dispute was not resolved'; END IF;
    UPDATE shop.demo_commerce_disputes SET settlement_decision=decision WHERE order_id=o.id;
   END IF;
  END IF;
  response:=shop.demo_commerce_lines('get',p_order,jsonb_build_object('role',viewer));
 ELSE
  response:=shop.demo_commerce_lines(p_action,p_order,p_data);
 END IF;
 IF response?'order' THEN
  SELECT t.* INTO o FROM shop.demo_commerce_orders t WHERE t.id=p_order;
  details:=shop.demo_seller_settlement_status(o);
  IF response->>'viewer'='buyer' THEN
   details:=jsonb_build_object('canConfirmReceipt',details->'canConfirmReceipt');
  END IF;
  response:=jsonb_set(response,'{order,settlement}',details,true);
  IF response->'order'?'dispute' THEN
   SELECT t.* INTO d FROM shop.demo_commerce_disputes t WHERE t.order_id=p_order;
   IF d.settlement_decision IS NOT NULL THEN
    response:=jsonb_set(response,'{order,dispute,decision}',to_jsonb(d.settlement_decision),true);
   END IF;
  END IF;
 ELSIF response?'orders' AND p_data->>'role' IN ('admin','seller') THEN
  SELECT coalesce(jsonb_agg(x.entry||jsonb_build_object('settlementStatus',shop.demo_seller_settlement_status(ord)->>'status')
   ORDER BY x.seq),'[]'::jsonb) INTO states
  FROM jsonb_array_elements(response->'orders') WITH ORDINALITY AS x(entry,seq)
  JOIN shop.demo_commerce_orders ord ON ord.id=(x.entry->>'id')::uuid;
  response:=jsonb_set(response,'{orders}',states,false);
 END IF;
 RETURN response;
END;
$$;
REVOKE ALL ON FUNCTION shop.demo_commerce_settlement(text,uuid,jsonb) FROM PUBLIC,eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.demo_commerce_settlement(text,uuid,jsonb) TO eshop_public_app;
COMMIT;
