BEGIN;
CREATE TABLE shop.seller_order_pauses (
 store_id uuid PRIMARY KEY REFERENCES shop.seller_stores(id) ON DELETE CASCADE,
 paused_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
ALTER TABLE shop.seller_order_pauses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.seller_order_pauses FROM PUBLIC,eshop_public_app,eshop_owner_runtime;

CREATE FUNCTION shop.seller_pause_change(p_actor uuid,p_paused boolean) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE s uuid; moment timestamptz;
BEGIN
 SELECT st.id INTO s FROM shop.seller_stores st JOIN shop.local_users u ON u.id=st.owner_id
 WHERE st.owner_id=p_actor AND st.status='approved' AND NOT u.blocked;
 IF s IS NULL THEN RETURN NULL; END IF;
 IF p_paused IS NOT NULL THEN
  PERFORM pg_advisory_xact_lock(hashtextextended('easyshop:order-pause:'||s::text,0));
  -- Serialize against all new order writes for this store without changing its approval.
  PERFORM 1 FROM shop.seller_stores st JOIN shop.local_users u ON u.id=st.owner_id
  WHERE st.id=s AND st.owner_id=p_actor AND st.status='approved' AND NOT u.blocked;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF p_paused THEN
   INSERT INTO shop.seller_order_pauses(store_id) VALUES(s) ON CONFLICT(store_id) DO NOTHING;
  ELSE
   DELETE FROM shop.seller_order_pauses WHERE store_id=s;
  END IF;
 END IF;
 SELECT paused_at INTO moment FROM shop.seller_order_pauses WHERE store_id=s;
 RETURN jsonb_build_object('paused',moment IS NOT NULL,'pausedAt',moment);
END $$;

CREATE FUNCTION shop.public_seller_accepts_orders(p_store uuid) RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT p.store_id IS NULL
 FROM shop.seller_stores s LEFT JOIN shop.seller_order_pauses p ON p.store_id=s.id
 JOIN shop.local_users u ON u.id=s.owner_id
 WHERE s.id=p_store AND s.status='approved' AND NOT u.blocked
$$;

CREATE FUNCTION shop.guard_paused_seller_new_order() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE s uuid;
BEGIN
 IF TG_TABLE_NAME='purchase_chat_threads' THEN s:=NEW.store_id; ELSE s:=NEW.seller_id; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('easyshop:order-pause:'||s::text,0));
 IF EXISTS(SELECT 1 FROM shop.seller_order_pauses WHERE store_id=s) THEN
  RAISE EXCEPTION 'seller_orders_paused' USING ERRCODE='P0001';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_purchase_chat_paused_store BEFORE INSERT ON shop.purchase_chat_threads
 FOR EACH ROW EXECUTE FUNCTION shop.guard_paused_seller_new_order();
CREATE TRIGGER guard_checkout_paused_store BEFORE INSERT ON shop.seller_order_lines
 FOR EACH ROW EXECUTE FUNCTION shop.guard_paused_seller_new_order();
REVOKE ALL ON FUNCTION shop.seller_pause_change(uuid,boolean),shop.public_seller_accepts_orders(uuid),shop.guard_paused_seller_new_order()
 FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
GRANT EXECUTE ON FUNCTION shop.seller_pause_change(uuid,boolean),shop.public_seller_accepts_orders(uuid) TO eshop_public_app;
COMMIT;
