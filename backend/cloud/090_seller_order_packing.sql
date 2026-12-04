-- An internal operations checkbox, not a payment, chat or fulfillment-state transition.
CREATE TABLE shop.seller_order_packing (
 thread_id uuid PRIMARY KEY REFERENCES shop.purchase_chat_threads(id) ON DELETE CASCADE,
 store_id uuid NOT NULL REFERENCES shop.seller_stores(id),
 packed boolean NOT NULL,
 marked_by uuid NOT NULL REFERENCES shop.local_users(id),
 updated_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
ALTER TABLE shop.seller_order_packing ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.seller_order_packing FROM PUBLIC,eshop_public_app,eshop_owner_runtime;

CREATE FUNCTION shop.seller_order_packing_read(actor uuid, order_ids uuid[]) RETURNS uuid[]
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT coalesce(array_agg(p.thread_id),'{}'::uuid[])
 FROM shop.seller_order_packing p
 JOIN shop.purchase_chat_threads t ON t.id=p.thread_id AND t.store_id=p.store_id
 JOIN shop.seller_stores s ON s.id=p.store_id AND s.owner_id=t.seller_id
 WHERE p.thread_id=ANY(order_ids) AND p.packed AND s.status='approved'
 AND EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=s.owner_id AND NOT u.blocked)
 AND EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=actor AND NOT u.blocked)
 AND (s.owner_id=actor OR EXISTS(SELECT 1 FROM shop.seller_order_staff x WHERE x.store_id=s.id AND x.user_id=actor));
$$;

CREATE FUNCTION shop.seller_order_packing_mark(actor uuid, order_id uuid, is_packed boolean) RETURNS boolean
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE shop_id uuid;
BEGIN
 SELECT s.id INTO shop_id FROM shop.purchase_chat_threads t
 JOIN shop.seller_stores s ON s.id=t.store_id AND s.owner_id=t.seller_id
 LEFT JOIN shop.purchase_chat_commerce c ON c.thread_id=t.id
 WHERE t.id=order_id AND s.status='approved' AND t.milestone IN ('paid','preparing')
 AND c.cancellation->>'status' IS DISTINCT FROM 'approved'
 AND EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=s.owner_id AND NOT u.blocked)
 AND EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=actor AND NOT u.blocked)
 AND (s.owner_id=actor OR EXISTS(SELECT 1 FROM shop.seller_order_staff x WHERE x.store_id=s.id AND x.user_id=actor))
 FOR SHARE OF t,s;
 IF NOT FOUND OR is_packed IS NULL THEN RETURN false; END IF;
 INSERT INTO shop.seller_order_packing(thread_id,store_id,packed,marked_by) VALUES(order_id,shop_id,is_packed,actor)
 ON CONFLICT(thread_id) DO UPDATE SET packed=EXCLUDED.packed,marked_by=EXCLUDED.marked_by,updated_at=statement_timestamp()
 WHERE seller_order_packing.store_id=EXCLUDED.store_id;
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION shop.seller_order_packing_read(uuid,uuid[]),shop.seller_order_packing_mark(uuid,uuid,boolean) FROM PUBLIC,eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.seller_order_packing_read(uuid,uuid[]),shop.seller_order_packing_mark(uuid,uuid,boolean) TO eshop_owner_runtime;
