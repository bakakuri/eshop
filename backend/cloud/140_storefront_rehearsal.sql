BEGIN;
CREATE TABLE shop.storefront_rehearsal_attempts (
 id uuid PRIMARY KEY,
 buyer_id uuid NOT NULL REFERENCES shop.local_users(id) ON DELETE CASCADE,
 nonce uuid NOT NULL,
 session_digest text UNIQUE CHECK(session_digest ~ '^[0-9a-f]{64}$'),
 amount_minor integer NOT NULL CHECK(amount_minor BETWEEN 100 AND 99999999),
 carts jsonb NOT NULL CHECK(jsonb_typeof(carts)='array' AND jsonb_array_length(carts) BETWEEN 1 AND 10),
 created_at timestamptz NOT NULL DEFAULT now(),
 committed_at timestamptz,
 UNIQUE(buyer_id,nonce)
);
CREATE TABLE shop.storefront_rehearsal_orders (
 id uuid PRIMARY KEY,
 attempt_id uuid NOT NULL REFERENCES shop.storefront_rehearsal_attempts(id) ON DELETE CASCADE,
 store_id uuid NOT NULL REFERENCES shop.seller_stores(id) ON DELETE CASCADE,
 items jsonb NOT NULL CHECK(jsonb_typeof(items)='array' AND jsonb_array_length(items) BETWEEN 1 AND 10),
 total_minor integer NOT NULL CHECK(total_minor BETWEEN 100 AND 99999999),
 stage text NOT NULL DEFAULT 'unfulfilled' CHECK(stage IN ('unfulfilled','preparing','shipped','delivered')),
 created_at timestamptz(3) NOT NULL DEFAULT now(),
 UNIQUE(attempt_id,store_id)
);
CREATE TABLE shop.storefront_rehearsal_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 order_id uuid NOT NULL REFERENCES shop.storefront_rehearsal_orders(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('payment_paid','fulfillment_preparing','fulfillment_shipped','fulfillment_delivered')),
 at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(order_id,kind)
);
CREATE TABLE shop.storefront_rehearsal_seen (
 event_id bigint NOT NULL REFERENCES shop.storefront_rehearsal_events(id) ON DELETE CASCADE,
 actor_id uuid NOT NULL REFERENCES shop.local_users(id) ON DELETE CASCADE,
 PRIMARY KEY(event_id,actor_id)
);
CREATE INDEX ON shop.storefront_rehearsal_attempts(buyer_id,created_at DESC);
CREATE INDEX ON shop.storefront_rehearsal_orders(created_at DESC,id DESC);
CREATE INDEX ON shop.storefront_rehearsal_orders(store_id,created_at DESC,id DESC);
REVOKE ALL ON shop.storefront_rehearsal_attempts,shop.storefront_rehearsal_orders,shop.storefront_rehearsal_events,shop.storefront_rehearsal_seen FROM PUBLIC,eshop_public_app;
GRANT SELECT,INSERT,UPDATE ON shop.storefront_rehearsal_attempts,shop.storefront_rehearsal_orders TO eshop_owner_runtime;
GRANT SELECT,INSERT ON shop.storefront_rehearsal_events,shop.storefront_rehearsal_seen TO eshop_owner_runtime;
GRANT USAGE ON SEQUENCE shop.storefront_rehearsal_events_id_seq TO eshop_owner_runtime;
COMMIT;
