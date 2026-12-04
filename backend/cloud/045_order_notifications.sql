BEGIN;
-- Keep one rolling buyer-message notification per participant/thread; individual messages
-- remain in the chat. Purchase lifecycle notices are immutable and idempotent.
CREATE UNIQUE INDEX IF NOT EXISTS communication_one_purchase_notice
 ON shop.communication_notifications(user_id,object_id,state)
 WHERE state IN ('purchase_new','purchase_paid','purchase_shipped','purchase_delivered','purchase_buyer_message');

CREATE INDEX IF NOT EXISTS communication_recent_notices ON shop.communication_notifications(user_id,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS communication_pending_notices ON shop.communication_notifications(user_id)
 WHERE archived_at IS NULL AND read_at IS NULL;

CREATE OR REPLACE FUNCTION shop.notify_purchase_thread() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE notice_state text;
BEGIN
 IF TG_OP='INSERT' THEN
  INSERT INTO shop.communication_notifications(user_id,kind,object_id,state,created_at)
  SELECT DISTINCT u.id,'order',NEW.id,'purchase_new',NEW.created_at
   FROM shop.local_users u
   WHERE u.id<>NEW.buyer_id AND NOT u.blocked
    AND ((u.id=NEW.seller_id AND shop.purchase_chat_store_active(NEW.store_id,NEW.seller_id))
      OR (u.id=NEW.founder_id AND shop.purchase_chat_founder_active(NEW.founder_id)))
  ON CONFLICT DO NOTHING;
 ELSIF NEW.milestone IS DISTINCT FROM OLD.milestone AND NEW.milestone IN ('paid','shipped','delivered') THEN
  notice_state:='purchase_'||NEW.milestone;
  INSERT INTO shop.communication_notifications(user_id,kind,object_id,state,created_at)
  SELECT u.id,CASE WHEN NEW.milestone='paid' THEN 'order' ELSE 'shipment' END,NEW.id,notice_state,NEW.milestone_at
   FROM shop.local_users u WHERE u.id=NEW.buyer_id AND NOT u.blocked
  ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION shop.notify_purchase_thread() FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
CREATE TRIGGER notify_purchase_thread_change
 AFTER INSERT OR UPDATE OF milestone ON shop.purchase_chat_threads
 FOR EACH ROW EXECUTE FUNCTION shop.notify_purchase_thread();

CREATE OR REPLACE FUNCTION shop.notify_purchase_buyer_message() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.milestone IS NOT NULL OR NEW.commerce_event IS NOT NULL THEN RETURN NEW; END IF;
 INSERT INTO shop.communication_notifications(user_id,kind,object_id,state,created_at)
  SELECT DISTINCT u.id,'message',t.id,'purchase_buyer_message',NEW.created_at
   FROM shop.purchase_chat_threads t
   JOIN shop.local_users u ON u.id IN (t.seller_id,t.founder_id)
   WHERE t.id=NEW.thread_id AND NEW.sender_id=t.buyer_id AND u.id<>t.buyer_id AND NOT u.blocked
    AND ((u.id=t.seller_id AND shop.purchase_chat_store_active(t.store_id,t.seller_id))
      OR (u.id=t.founder_id AND shop.purchase_chat_founder_active(t.founder_id)))
 ON CONFLICT (user_id,object_id,state)
  WHERE state IN ('purchase_new','purchase_paid','purchase_shipped','purchase_delivered','purchase_buyer_message')
  DO UPDATE SET created_at=greatest(shop.communication_notifications.created_at,EXCLUDED.created_at),
                read_at=NULL,archived_at=NULL;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION shop.notify_purchase_buyer_message() FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
CREATE TRIGGER notify_purchase_buyer_message
 AFTER INSERT ON shop.purchase_chat_messages FOR EACH ROW EXECUTE FUNCTION shop.notify_purchase_buyer_message();
COMMIT;
