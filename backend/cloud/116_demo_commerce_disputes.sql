BEGIN;
CREATE TABLE shop.demo_commerce_disputes(
 order_id uuid PRIMARY KEY REFERENCES shop.demo_commerce_orders(id) ON DELETE CASCADE,
 reason text NOT NULL CHECK(length(reason) BETWEEN 3 AND 500),
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 resolved_at timestamptz,
 resolution text CHECK(resolution IS NULL OR length(resolution) BETWEEN 3 AND 500)
);
ALTER TABLE shop.demo_commerce_disputes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.demo_commerce_disputes FROM PUBLIC,eshop_public_app;
CREATE FUNCTION shop.demo_commerce_workflow(p_action text,p_order uuid,p_data jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE
 response jsonb;
 marked jsonb;
 issue shop.demo_commerce_disputes%ROWTYPE;
 description text;
 payment text;
BEGIN
 IF p_action IN ('dispute','resolve_dispute') THEN
  response:=shop.demo_commerce_action('get',p_order,jsonb_build_object('role',CASE p_action WHEN 'dispute' THEN 'buyer' ELSE 'admin' END));
  IF response?'error' THEN RETURN response; END IF;
  description:=btrim(coalesce(p_data->>'reason',''));
  IF length(description) NOT BETWEEN 3 AND 500 THEN RETURN jsonb_build_object('error','invalid'); END IF;
  SELECT o.payment_status INTO payment FROM shop.demo_commerce_orders o WHERE o.id=p_order FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','not_found'); END IF;
  SELECT d.* INTO issue FROM shop.demo_commerce_disputes d WHERE d.order_id=p_order;
  IF p_action='dispute' THEN
   IF NOT FOUND THEN
    IF payment='pending' THEN RETURN jsonb_build_object('error','conflict'); END IF;
    INSERT INTO shop.demo_commerce_disputes(order_id,reason) VALUES(p_order,description);
    INSERT INTO shop.demo_commerce_events(order_id,kind,actor_role) VALUES(p_order,'dispute_opened','buyer');
    UPDATE shop.demo_commerce_orders SET updated_at=clock_timestamp() WHERE id=p_order;
   ELSIF issue.reason<>description THEN RETURN jsonb_build_object('error','conflict');
   END IF;
   p_data:=jsonb_build_object('role','buyer');
  ELSE
   IF NOT FOUND THEN RETURN jsonb_build_object('error','not_found'); END IF;
   IF issue.status='open' THEN
    UPDATE shop.demo_commerce_disputes SET status='resolved',resolved_at=clock_timestamp(),resolution=description WHERE order_id=p_order;
    INSERT INTO shop.demo_commerce_events(order_id,kind,actor_role) VALUES(p_order,'dispute_resolved','admin');
    UPDATE shop.demo_commerce_orders SET updated_at=clock_timestamp() WHERE id=p_order;
   ELSIF issue.resolution<>description THEN RETURN jsonb_build_object('error','conflict');
   END IF;
   p_data:=jsonb_build_object('role','admin');
  END IF;
  p_action:='get';
 END IF;
 response:=shop.demo_commerce_action(p_action,p_order,p_data);
 IF response?'order' THEN
  SELECT d.* INTO issue FROM shop.demo_commerce_disputes d WHERE d.order_id=p_order;
  IF FOUND THEN
   marked:=jsonb_build_object('status',issue.status,'reason',issue.reason,'createdAt',issue.created_at,'resolvedAt',issue.resolved_at,'resolution',issue.resolution);
   RETURN jsonb_set(response,'{order,dispute}',marked,true);
  END IF;
 ELSIF response?'orders' THEN
  SELECT coalesce(jsonb_agg(x.entry||jsonb_build_object('disputeStatus',d.status) ORDER BY x.seq),'[]'::jsonb) INTO marked
  FROM jsonb_array_elements(response->'orders') WITH ORDINALITY AS x(entry,seq)
  LEFT JOIN shop.demo_commerce_disputes d ON d.order_id=(x.entry->>'id')::uuid;
  RETURN jsonb_set(response,'{orders}',marked,false);
 END IF;
 RETURN response;
END;
$$;
REVOKE ALL ON FUNCTION shop.demo_commerce_workflow(text,uuid,jsonb) FROM PUBLIC,eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.demo_commerce_workflow(text,uuid,jsonb) TO eshop_public_app;
COMMIT;
