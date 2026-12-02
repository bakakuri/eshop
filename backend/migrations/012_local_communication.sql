CREATE TABLE shop.communication_threads (
 id uuid PRIMARY KEY,kind text NOT NULL CHECK(kind IN ('support','seller')),
 customer_id uuid NOT NULL REFERENCES shop.local_users(id),
 seller_id uuid REFERENCES shop.seller_stores(id),order_id uuid REFERENCES shop.local_orders(id),
 subject text NOT NULL CHECK(length(subject) BETWEEN 1 AND 120),
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed')),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((kind='seller')=(seller_id IS NOT NULL AND order_id IS NOT NULL)),
 CHECK(kind<>'support' OR (seller_id IS NULL AND order_id IS NULL))
);
CREATE UNIQUE INDEX communication_seller_order ON shop.communication_threads(order_id,seller_id) WHERE kind='seller';
CREATE INDEX communication_customer ON shop.communication_threads(customer_id);
CREATE INDEX communication_seller ON shop.communication_threads(seller_id);
CREATE TABLE shop.communication_messages (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 thread_id uuid NOT NULL REFERENCES shop.communication_threads(id),
 author_id uuid NOT NULL REFERENCES shop.local_users(id),request_id uuid NOT NULL,
 body text NOT NULL CHECK(length(body) BETWEEN 1 AND 1500),created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(author_id,request_id)
);
CREATE INDEX communication_messages_thread ON shop.communication_messages(thread_id,id DESC);
CREATE TABLE shop.communication_read_state (
 user_id uuid NOT NULL REFERENCES shop.local_users(id),thread_id uuid NOT NULL REFERENCES shop.communication_threads(id),
 last_read bigint NOT NULL DEFAULT 0 CHECK(last_read>=0),archived boolean NOT NULL DEFAULT false,
 PRIMARY KEY(user_id,thread_id)
);
CREATE TABLE shop.communication_notifications (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,user_id uuid NOT NULL REFERENCES shop.local_users(id),
 kind text NOT NULL CHECK(kind IN ('message','ticket','order','shipment')),
 object_id uuid NOT NULL,state text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(),read_at timestamptz,archived_at timestamptz
);
CREATE INDEX communication_notifications_owner ON shop.communication_notifications(user_id,id DESC);
CREATE FUNCTION shop.notify_communication_message() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 INSERT INTO shop.communication_notifications(user_id,kind,object_id)
 SELECT DISTINCT u.id,'message',t.id FROM shop.communication_threads t
 JOIN shop.local_users u ON (u.id=t.customer_id OR (t.kind='support' AND u.role='admin') OR
 (t.kind='seller' AND EXISTS(SELECT 1 FROM shop.seller_stores s WHERE s.id=t.seller_id AND s.owner_id=u.id)))
 WHERE t.id=NEW.thread_id AND u.id<>NEW.author_id AND NOT u.blocked;
 RETURN NEW;
END $$;
CREATE TRIGGER communication_message_notify AFTER INSERT ON shop.communication_messages FOR EACH ROW EXECUTE FUNCTION shop.notify_communication_message();
CREATE FUNCTION shop.notify_communication_ticket() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF OLD.status IS DISTINCT FROM NEW.status THEN
 INSERT INTO shop.communication_notifications(user_id,kind,object_id,state)
 SELECT u.id,'ticket',NEW.id,NEW.status FROM shop.local_users u
 WHERE NOT u.blocked AND (u.id=NEW.customer_id OR u.role='admin');
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER communication_ticket_notify AFTER UPDATE OF status ON shop.communication_threads FOR EACH ROW WHEN(NEW.kind='support') EXECUTE FUNCTION shop.notify_communication_ticket();
CREATE FUNCTION shop.notify_communication_order() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 INSERT INTO shop.communication_notifications(user_id,kind,object_id,state)
 SELECT DISTINCT u.id,'order',NEW.order_id,NEW.status FROM shop.local_users u
 WHERE NOT u.blocked AND (u.id=(SELECT o.user_id FROM shop.local_orders o WHERE o.id=NEW.order_id)
 OR EXISTS(SELECT 1 FROM shop.seller_order_lines l JOIN shop.seller_stores s ON s.id=l.seller_id WHERE l.order_id=NEW.order_id AND s.owner_id=u.id));
 RETURN NEW;
END $$;
CREATE TRIGGER communication_order_notify AFTER INSERT ON shop.local_order_events FOR EACH ROW EXECUTE FUNCTION shop.notify_communication_order();
CREATE FUNCTION shop.notify_communication_shipment() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NEW.note<>'assignment' THEN
 INSERT INTO shop.communication_notifications(user_id,kind,object_id,state)
 SELECT DISTINCT u.id,'shipment',NEW.shipment_id,NEW.status FROM shop.shipments s
 JOIN shop.local_orders o ON o.id=s.order_id LEFT JOIN shop.seller_stores st ON st.id=s.seller_id
 JOIN shop.local_users u ON (u.id=o.user_id OR u.id=st.owner_id)
 WHERE s.id=NEW.shipment_id AND NOT u.blocked;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER communication_shipment_notify AFTER INSERT ON shop.shipment_events FOR EACH ROW EXECUTE FUNCTION shop.notify_communication_shipment();
REVOKE ALL ON shop.communication_threads,shop.communication_messages,shop.communication_read_state,shop.communication_notifications FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION shop.notify_communication_message(),shop.notify_communication_ticket(),shop.notify_communication_order(),shop.notify_communication_shipment() FROM PUBLIC;
