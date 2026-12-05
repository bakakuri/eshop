BEGIN;
CREATE TABLE shop.local_checkout_delivery (
 order_id uuid PRIMARY KEY REFERENCES shop.demo_commerce_orders(id) ON DELETE CASCADE,
 destination jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp()
);
ALTER TABLE shop.local_checkout_delivery ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.local_checkout_delivery FROM PUBLIC,eshop_public_app,eshop_owner_runtime;

CREATE FUNCTION shop.local_checkout_save_destination(p_checkout uuid,p_destination jsonb) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=shop.storefront_actor(); target record; done_count integer:=0; previous jsonb;
BEGIN
 IF a IS NULL OR NOT EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=a AND NOT u.blocked) THEN
  RAISE EXCEPTION 'Shipment not permitted' USING ERRCODE='PT423'; END IF;
 IF pg_catalog.jsonb_typeof(p_destination) IS DISTINCT FROM 'object'
 THEN RAISE EXCEPTION 'Invalid shipment data' USING ERRCODE='PT424'; END IF;
 IF (SELECT count(*) FROM pg_catalog.jsonb_object_keys(p_destination))<>4
  OR EXISTS(SELECT 1 FROM pg_catalog.jsonb_each(p_destination) x WHERE pg_catalog.jsonb_typeof(x.value)<>'string')
  OR NOT (p_destination ?& ARRAY['recipient','street','phone','postalCode'])
  OR length(p_destination->>'recipient') NOT BETWEEN 2 AND 80
  OR length(p_destination->>'street') NOT BETWEEN 5 AND 160
  OR p_destination->>'phone' !~ '^\+?[0-9]{7,15}$'
  OR p_destination->>'postalCode' !~ '^([0-9]{4})?$'
  OR p_destination->>'recipient' ~ '[[:cntrl:]]' OR p_destination->>'street' ~ '[[:cntrl:]]'
 THEN RAISE EXCEPTION 'Invalid shipment data' USING ERRCODE='PT424'; END IF;

 FOR target IN SELECT o.id,o.payment_status FROM shop.demo_commerce_orders o
  WHERE o.buyer_id=a AND o.quote->>'inventoryMode'='physical-v1' AND o.quote->>'delivery'='courier'
  AND (o.id=p_checkout OR EXISTS (
   SELECT 1 FROM shop.demo_marketplace_checkout_orders m
   JOIN shop.demo_marketplace_checkouts c ON c.id=m.checkout_id
   WHERE m.order_id=o.id AND m.checkout_id=p_checkout AND c.buyer_id=a
  )) ORDER BY o.id FOR UPDATE OF o
 LOOP
  SELECT destination INTO previous FROM shop.local_checkout_delivery WHERE order_id=target.id;
  IF FOUND THEN
   IF previous IS DISTINCT FROM p_destination THEN
    RAISE EXCEPTION 'Previously confirmed shipment data cannot be overwritten' USING ERRCODE='PT423';
   END IF;
  ELSIF target.payment_status='pending' THEN
   INSERT INTO shop.local_checkout_delivery(order_id,destination) VALUES(target.id,p_destination);
  ELSE RAISE EXCEPTION 'Shipment no longer accepts a destination' USING ERRCODE='PT423';
  END IF;
  done_count:=done_count+1;
 END LOOP;
 IF done_count=0 THEN RAISE EXCEPTION 'Shipment not available' USING ERRCODE='PT423'; END IF;
END $$;

CREATE FUNCTION shop.local_checkout_get_destination(p_order uuid,p_role text) RETURNS jsonb
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT delivery.destination FROM shop.local_checkout_delivery delivery
 JOIN shop.demo_commerce_orders o ON o.id=delivery.order_id
 JOIN shop.local_users u ON u.id=shop.storefront_actor() AND NOT u.blocked
 WHERE o.id=p_order AND o.quote->>'inventoryMode'='physical-v1'
 AND NOT (o.payment_status IN ('pending','processing') AND o.held_until<=pg_catalog.statement_timestamp())
 AND (
  (p_role='buyer' AND o.buyer_id=u.id) OR
  (p_role='seller' AND o.payment_status IN ('paid','partially_refunded')
   AND EXISTS(SELECT 1 FROM shop.seller_stores s WHERE s.id=o.store_id AND s.owner_id=u.id AND s.status='approved')))
$$;

CREATE FUNCTION shop.local_checkout_delivery_guard() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.quote->>'inventoryMode' IS DISTINCT FROM 'physical-v1' OR NEW.quote->>'delivery' IS DISTINCT FROM 'courier' THEN RETURN NEW; END IF;
 IF (NEW.payment_status='paid' AND OLD.payment_status='pending' OR
     NEW.fulfillment_status='shipped' AND OLD.fulfillment_status IS DISTINCT FROM 'shipped')
    AND NOT EXISTS(SELECT 1 FROM shop.local_checkout_delivery WHERE order_id=NEW.id)
 THEN RAISE EXCEPTION 'Delivery address required' USING ERRCODE='PT424'; END IF;
 IF OLD.payment_status IN ('pending','processing') AND NEW.payment_status IN ('expired','declined') THEN
  DELETE FROM shop.local_checkout_delivery WHERE order_id=NEW.id;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER local_checkout_delivery_guard BEFORE UPDATE OF payment_status,fulfillment_status ON shop.demo_commerce_orders
 FOR EACH ROW EXECUTE FUNCTION shop.local_checkout_delivery_guard();

REVOKE EXECUTE ON FUNCTION shop.local_checkout_save_destination(uuid,jsonb),
 shop.local_checkout_get_destination(uuid,text),shop.local_checkout_delivery_guard() FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
GRANT EXECUTE ON FUNCTION shop.local_checkout_save_destination(uuid,jsonb),
 shop.local_checkout_get_destination(uuid,text) TO eshop_public_app;
COMMIT;
