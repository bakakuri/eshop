CREATE TABLE IF NOT EXISTS shop.support_tickets (
 id uuid PRIMARY KEY,
 owner_id uuid NOT NULL REFERENCES shop.local_users(id),
 subject text NOT NULL CHECK (char_length(subject) BETWEEN 1 AND 120),
 status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
 customer_archived boolean NOT NULL DEFAULT false,
 founder_archived boolean NOT NULL DEFAULT false,
 customer_read bigint NOT NULL DEFAULT 0 CHECK (customer_read>=0),
 founder_read bigint NOT NULL DEFAULT 0 CHECK (founder_read>=0),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS shop.support_messages (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 ticket_id uuid NOT NULL REFERENCES shop.support_tickets(id),
 author text NOT NULL DEFAULT 'customer' CHECK (author IN ('customer','founder')),
 body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS support_tickets_owner_idx ON shop.support_tickets(owner_id,updated_at DESC);
CREATE INDEX IF NOT EXISTS support_tickets_inbox_idx ON shop.support_tickets(founder_archived,updated_at DESC);
CREATE INDEX IF NOT EXISTS support_messages_ticket_idx ON shop.support_messages(ticket_id,id DESC);
ALTER TABLE shop.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.support_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.support_tickets,shop.support_messages FROM PUBLIC;
GRANT SELECT, INSERT(id,owner_id,subject), UPDATE(status,customer_archived,customer_read,updated_at) ON shop.support_tickets TO eshop_public_app;
GRANT SELECT, INSERT(ticket_id,body) ON shop.support_messages TO eshop_public_app;
GRANT USAGE ON SEQUENCE shop.support_messages_id_seq TO eshop_public_app,eshop_owner_runtime;
GRANT SELECT, UPDATE(status,founder_archived,founder_read,updated_at) ON shop.support_tickets TO eshop_owner_runtime;
GRANT SELECT, INSERT(ticket_id,author,body) ON shop.support_messages TO eshop_owner_runtime;
DROP POLICY IF EXISTS support_ticket_own_select ON shop.support_tickets;
DROP POLICY IF EXISTS support_ticket_own_insert ON shop.support_tickets;
DROP POLICY IF EXISTS support_ticket_own_update ON shop.support_tickets;
DROP POLICY IF EXISTS support_message_own_select ON shop.support_messages;
DROP POLICY IF EXISTS support_message_own_insert ON shop.support_messages;
DROP POLICY IF EXISTS support_ticket_founder ON shop.support_tickets;
DROP POLICY IF EXISTS support_message_founder ON shop.support_messages;
CREATE POLICY support_ticket_own_select ON shop.support_tickets FOR SELECT TO eshop_public_app USING
 (owner_id=nullif(current_setting('eshop.support_actor',true),'')::uuid);
CREATE POLICY support_ticket_own_insert ON shop.support_tickets FOR INSERT TO eshop_public_app WITH CHECK
 (owner_id=nullif(current_setting('eshop.support_actor',true),'')::uuid AND status='open' AND NOT customer_archived AND NOT founder_archived AND customer_read=0 AND founder_read=0);
CREATE POLICY support_ticket_own_update ON shop.support_tickets FOR UPDATE TO eshop_public_app USING
 (owner_id=nullif(current_setting('eshop.support_actor',true),'')::uuid) WITH CHECK
 (owner_id=nullif(current_setting('eshop.support_actor',true),'')::uuid);
CREATE POLICY support_message_own_select ON shop.support_messages FOR SELECT TO eshop_public_app USING
 (EXISTS (SELECT 1 FROM shop.support_tickets t WHERE t.id=ticket_id AND t.owner_id=nullif(current_setting('eshop.support_actor',true),'')::uuid));
CREATE POLICY support_message_own_insert ON shop.support_messages FOR INSERT TO eshop_public_app WITH CHECK
 (author='customer' AND EXISTS (SELECT 1 FROM shop.support_tickets t WHERE t.id=ticket_id AND t.status='open' AND t.owner_id=nullif(current_setting('eshop.support_actor',true),'')::uuid));
CREATE POLICY support_ticket_founder ON shop.support_tickets TO eshop_owner_runtime USING (true) WITH CHECK (true);
CREATE POLICY support_message_founder ON shop.support_messages TO eshop_owner_runtime USING (true) WITH CHECK (author='founder');
