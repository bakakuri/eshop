BEGIN;
CREATE TABLE shop.stripe_return_evidence (
 return_id uuid PRIMARY KEY REFERENCES shop.demo_commerce_returns(id) ON DELETE CASCADE,
 jpeg bytea NOT NULL CHECK (octet_length(jpeg) >= 24 AND octet_length(jpeg) <= 192000 AND substring(jpeg,1,3)=decode('ffd8ff','hex'))
);
ALTER TABLE shop.stripe_return_evidence ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.stripe_return_evidence FROM PUBLIC,eshop_public_app,eshop_owner_runtime;

CREATE FUNCTION shop.stripe_attach_return_evidence(p_order uuid,p_return uuid,p_jpeg bytea) RETURNS boolean
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT EXISTS (
   SELECT 1 FROM shop.demo_commerce_returns r JOIN shop.demo_commerce_orders o ON o.id=r.order_id
   JOIN shop.local_users u ON u.id=o.buyer_id
   WHERE r.id=p_return AND o.id=p_order AND r.status='pending' AND o.buyer_id=shop.storefront_actor() AND NOT u.blocked
 ) OR shop.stripe_order_aftercare(p_order,'buyer') IS NULL THEN RETURN false; END IF;
 INSERT INTO shop.stripe_return_evidence(return_id,jpeg) VALUES(p_return,p_jpeg) ON CONFLICT DO NOTHING;
 RETURN FOUND;
END $$;

CREATE FUNCTION shop.stripe_order_return_evidence(p_order uuid,p_role text,p_return uuid DEFAULT NULL) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE answer jsonb;
BEGIN
 IF NOT EXISTS (SELECT 1 FROM shop.local_users WHERE id=shop.storefront_actor() AND NOT blocked)
   OR shop.stripe_order_aftercare(p_order,p_role) IS NULL THEN RETURN NULL; END IF;
 IF p_return IS NULL THEN
  SELECT coalesce(jsonb_agg(r.id),'[]'::jsonb) INTO answer FROM shop.demo_commerce_returns r
  JOIN shop.stripe_return_evidence e ON e.return_id=r.id WHERE r.order_id=p_order;
 ELSE
  SELECT jsonb_build_object('jpeg',replace(encode(e.jpeg,'base64'),chr(10),'')) INTO answer
  FROM shop.demo_commerce_returns r JOIN shop.stripe_return_evidence e ON e.return_id=r.id
  WHERE r.order_id=p_order AND r.id=p_return;
 END IF;
 RETURN answer;
END $$;
REVOKE ALL ON FUNCTION shop.stripe_attach_return_evidence(uuid,uuid,bytea),shop.stripe_order_return_evidence(uuid,text,uuid) FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
GRANT EXECUTE ON FUNCTION shop.stripe_attach_return_evidence(uuid,uuid,bytea),shop.stripe_order_return_evidence(uuid,text,uuid) TO eshop_public_app;

ALTER TABLE shop.support_tickets ADD COLUMN order_id uuid REFERENCES shop.demo_commerce_orders(id) ON DELETE SET NULL;
CREATE INDEX support_tickets_order_idx ON shop.support_tickets(order_id) WHERE order_id IS NOT NULL;
CREATE FUNCTION shop.support_order_is_owned(p_order uuid) RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(
  SELECT 1 FROM shop.demo_commerce_orders o
  JOIN shop.local_users u ON u.id=o.buyer_id
  WHERE o.id=p_order AND NOT u.blocked AND o.buyer_id=nullif(current_setting('eshop.support_actor',true),'')::uuid
 );
$$;
REVOKE ALL ON FUNCTION shop.support_order_is_owned(uuid) FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
GRANT EXECUTE ON FUNCTION shop.support_order_is_owned(uuid) TO eshop_public_app;
GRANT INSERT(order_id) ON shop.support_tickets TO eshop_public_app;
DROP POLICY support_ticket_own_insert ON shop.support_tickets;
CREATE POLICY support_ticket_own_insert ON shop.support_tickets FOR INSERT TO eshop_public_app WITH CHECK
 (owner_id=nullif(current_setting('eshop.support_actor',true),'')::uuid AND status='open' AND NOT customer_archived AND NOT founder_archived AND customer_read=0 AND founder_read=0
 AND (order_id IS NULL OR shop.support_order_is_owned(order_id)));
COMMIT;
