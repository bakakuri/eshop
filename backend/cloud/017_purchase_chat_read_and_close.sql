-- Per-participant read receipt and founder-only moderation; no DELETE of history.
CREATE TABLE shop.purchase_chat_reads (
 thread_id uuid NOT NULL REFERENCES shop.purchase_chat_threads(id) ON DELETE CASCADE,
 account_id uuid NOT NULL REFERENCES shop.local_users(id) ON DELETE CASCADE,
 last_read_id bigint NOT NULL CHECK (last_read_id>=0),
 PRIMARY KEY(thread_id,account_id)
);
CREATE TABLE shop.purchase_chat_closures (
 thread_id uuid PRIMARY KEY REFERENCES shop.purchase_chat_threads(id) ON DELETE CASCADE,
 founder_id uuid NOT NULL REFERENCES shop.local_users(id),
 closed_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
ALTER TABLE shop.purchase_chat_reads ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.purchase_chat_closures ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.purchase_chat_reads,shop.purchase_chat_closures FROM PUBLIC;
GRANT SELECT, INSERT (thread_id,account_id,last_read_id), UPDATE(last_read_id) ON shop.purchase_chat_reads TO eshop_public_app;
GRANT SELECT, INSERT (thread_id,founder_id) ON shop.purchase_chat_closures TO eshop_public_app;
CREATE POLICY purchase_chat_read_marker_own ON shop.purchase_chat_reads TO eshop_public_app
 USING (account_id=shop.purchase_chat_actor() AND EXISTS (SELECT 1 FROM shop.purchase_chat_threads t WHERE t.id=purchase_chat_reads.thread_id))
 WITH CHECK (account_id=shop.purchase_chat_actor() AND EXISTS (SELECT 1 FROM shop.purchase_chat_threads t WHERE t.id=purchase_chat_reads.thread_id)
  AND (last_read_id=0 OR EXISTS (SELECT 1 FROM shop.purchase_chat_messages m WHERE m.thread_id=purchase_chat_reads.thread_id AND m.id=purchase_chat_reads.last_read_id)));
CREATE POLICY purchase_chat_closure_visible ON shop.purchase_chat_closures FOR SELECT TO eshop_public_app
 USING (EXISTS (SELECT 1 FROM shop.purchase_chat_threads t WHERE t.id=purchase_chat_closures.thread_id));
CREATE POLICY purchase_chat_closure_founder ON shop.purchase_chat_closures FOR INSERT TO eshop_public_app
 WITH CHECK (founder_id=shop.purchase_chat_actor() AND shop.purchase_chat_founder_active(founder_id)
   AND EXISTS (SELECT 1 FROM shop.purchase_chat_threads t WHERE t.id=purchase_chat_closures.thread_id AND t.founder_id=purchase_chat_closures.founder_id));

DROP POLICY purchase_chat_message_create ON shop.purchase_chat_messages;
CREATE POLICY purchase_chat_message_create ON shop.purchase_chat_messages FOR INSERT TO eshop_public_app
 WITH CHECK (sender_id=shop.purchase_chat_actor()
  AND NOT EXISTS (SELECT 1 FROM shop.purchase_chat_closures x WHERE x.thread_id=purchase_chat_messages.thread_id)
  AND EXISTS (SELECT 1 FROM shop.purchase_chat_threads t WHERE t.id=purchase_chat_messages.thread_id
   AND shop.purchase_chat_can_reply(t.buyer_id,t.seller_id,t.founder_id,t.store_id)));
