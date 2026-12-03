-- Additive hosted tables for inquiries only; no order, payment or inventory mutations.
CREATE TABLE shop.purchase_chat_threads (
 id uuid PRIMARY KEY,
 buyer_id uuid NOT NULL REFERENCES shop.local_users(id),
 seller_id uuid NOT NULL REFERENCES shop.local_users(id),
 founder_id uuid NOT NULL REFERENCES shop.local_users(id),
 store_id uuid NOT NULL REFERENCES shop.seller_stores(id),
 product_id text NOT NULL CHECK (product_id ~ '^[a-z0-9][a-z0-9_-]{0,159}$'),
 item_key text NOT NULL CHECK (item_key ~ '^[0-9a-f]{64}$'),
 quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 1000000),
 snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot)='object' AND snapshot ? 'id' AND snapshot->>'id'=product_id),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 UNIQUE(buyer_id,seller_id,founder_id,store_id,item_key,quantity)
);
CREATE INDEX purchase_chats_buyer_activity ON shop.purchase_chat_threads(buyer_id,updated_at DESC,id);
CREATE INDEX purchase_chats_seller_activity ON shop.purchase_chat_threads(seller_id,updated_at DESC,id);
CREATE INDEX purchase_chats_founder_activity ON shop.purchase_chat_threads(founder_id,updated_at DESC,id);

CREATE TABLE shop.purchase_chat_messages (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 thread_id uuid NOT NULL REFERENCES shop.purchase_chat_threads(id),
 sender_id uuid NOT NULL REFERENCES shop.local_users(id),
 body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 1500),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE INDEX purchase_chat_message_thread_id ON shop.purchase_chat_messages(thread_id,id DESC);
ALTER TABLE shop.purchase_chat_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.purchase_chat_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.purchase_chat_threads,shop.purchase_chat_messages,shop.purchase_chat_messages_id_seq FROM PUBLIC;
GRANT SELECT ON shop.purchase_chat_threads,shop.purchase_chat_messages TO eshop_public_app;
GRANT INSERT (id,buyer_id,seller_id,founder_id,store_id,product_id,item_key,quantity,snapshot),UPDATE(updated_at) ON shop.purchase_chat_threads TO eshop_public_app;
GRANT INSERT (thread_id,sender_id,body) ON shop.purchase_chat_messages TO eshop_public_app;
GRANT USAGE ON shop.purchase_chat_messages_id_seq TO eshop_public_app;

-- Security INVOKER helpers preserve existing seller/account RLS. They expose no contact information.
CREATE FUNCTION shop.purchase_chat_actor() RETURNS uuid
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$ SELECT nullif(current_setting('eshop.purchase_chat_actor',true),'')::uuid $$;
CREATE FUNCTION shop.purchase_chat_store_active(store_id uuid,seller_id uuid) RETURNS boolean
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$
 SELECT EXISTS (SELECT 1 FROM shop.seller_stores s WHERE s.id=store_id AND s.owner_id=seller_id AND s.status='approved')
 AND EXISTS (SELECT 1 FROM shop.local_users u WHERE u.id=seller_id AND NOT u.blocked
  AND (u.role IN ('customer','catalog_manager','order_manager') OR (u.role='admin' AND u.is_founder)))
$$;
CREATE FUNCTION shop.purchase_chat_founder_active(founder_id uuid) RETURNS boolean
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$ SELECT EXISTS (SELECT 1 FROM shop.local_users u WHERE u.id=founder_id AND u.is_founder AND u.role='admin' AND NOT u.blocked) $$;
CREATE FUNCTION shop.purchase_chat_visible(buyer_id uuid,seller_id uuid,founder_id uuid,store_id uuid) RETURNS boolean
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$
 SELECT (buyer_id=shop.purchase_chat_actor()
  OR (seller_id=shop.purchase_chat_actor() AND shop.purchase_chat_store_active(store_id,seller_id))
  OR (founder_id=shop.purchase_chat_actor() AND shop.purchase_chat_founder_active(founder_id)))
 AND EXISTS (SELECT 1 FROM shop.local_users u WHERE u.id=shop.purchase_chat_actor() AND NOT u.blocked)
$$;
CREATE FUNCTION shop.purchase_chat_can_reply(buyer_id uuid,seller_id uuid,founder_id uuid,store_id uuid) RETURNS boolean
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$
 SELECT shop.purchase_chat_store_active(store_id,seller_id) AND shop.purchase_chat_founder_active(founder_id)
 AND EXISTS (SELECT 1 FROM shop.local_users u WHERE u.id=buyer_id AND NOT u.blocked
   AND (u.role IN ('customer','catalog_manager','order_manager') OR (u.role='admin' AND u.is_founder)))
$$;
REVOKE ALL ON FUNCTION shop.purchase_chat_actor(),shop.purchase_chat_store_active(uuid,uuid),shop.purchase_chat_founder_active(uuid),shop.purchase_chat_visible(uuid,uuid,uuid,uuid),shop.purchase_chat_can_reply(uuid,uuid,uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.purchase_chat_actor(),shop.purchase_chat_store_active(uuid,uuid),shop.purchase_chat_founder_active(uuid),shop.purchase_chat_visible(uuid,uuid,uuid,uuid),shop.purchase_chat_can_reply(uuid,uuid,uuid,uuid) TO eshop_public_app;

CREATE POLICY purchase_chat_thread_read ON shop.purchase_chat_threads FOR SELECT TO eshop_public_app
 USING (shop.purchase_chat_visible(buyer_id,seller_id,founder_id,store_id));
CREATE POLICY purchase_chat_thread_create ON shop.purchase_chat_threads FOR INSERT TO eshop_public_app
 WITH CHECK (buyer_id=shop.purchase_chat_actor()
  AND shop.purchase_chat_can_reply(buyer_id,seller_id,founder_id,store_id)
  AND EXISTS (SELECT 1 FROM shop.product_details d JOIN shop.catalog_products p ON p.id=d.product_id
   WHERE d.product_id=purchase_chat_threads.product_id AND d.seller_id=purchase_chat_threads.store_id
     AND NOT d.is_demo AND p.status='active' AND p.payload->'demo' IS DISTINCT FROM 'true'::jsonb
     AND EXISTS (WITH RECURSIVE ancestry AS (
       SELECT id,parent_id,enabled FROM shop.categories WHERE id=d.category_id
       UNION SELECT c.id,c.parent_id,c.enabled FROM shop.categories c JOIN ancestry a ON c.id=a.parent_id
     ) SELECT 1 FROM ancestry WHERE parent_id IS NULL AND NOT EXISTS (SELECT 1 FROM ancestry WHERE NOT enabled))));

CREATE POLICY purchase_chat_thread_bump ON shop.purchase_chat_threads FOR UPDATE TO eshop_public_app
 USING (shop.purchase_chat_visible(buyer_id,seller_id,founder_id,store_id))
 WITH CHECK (shop.purchase_chat_visible(buyer_id,seller_id,founder_id,store_id));
CREATE POLICY purchase_chat_message_read ON shop.purchase_chat_messages FOR SELECT TO eshop_public_app
 USING (EXISTS (SELECT 1 FROM shop.purchase_chat_threads t WHERE t.id=purchase_chat_messages.thread_id));
CREATE POLICY purchase_chat_message_create ON shop.purchase_chat_messages FOR INSERT TO eshop_public_app
 WITH CHECK (sender_id=shop.purchase_chat_actor()
  AND EXISTS (SELECT 1 FROM shop.purchase_chat_threads t WHERE t.id=purchase_chat_messages.thread_id
   AND shop.purchase_chat_can_reply(t.buyer_id,t.seller_id,t.founder_id,t.store_id)));
