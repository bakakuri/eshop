ALTER TABLE shop.local_users ADD COLUMN role text NOT NULL DEFAULT 'customer' CHECK(role IN ('customer','admin','catalog_manager','order_manager'));
ALTER TABLE shop.local_users ADD COLUMN blocked boolean NOT NULL DEFAULT false;
ALTER TABLE shop.categories ADD COLUMN enabled boolean NOT NULL DEFAULT true;
ALTER TABLE shop.brands ADD COLUMN enabled boolean NOT NULL DEFAULT true;
ALTER TABLE shop.local_orders DROP CONSTRAINT local_orders_status_check;
ALTER TABLE shop.local_orders ADD CHECK(status IN ('processing','prepared','shipped','delivered','cancelled'));
ALTER TABLE shop.local_order_events DROP CONSTRAINT local_order_events_status_check;
ALTER TABLE shop.local_order_events ADD CHECK(status IN ('processing','prepared','shipped','delivered','cancelled'));
CREATE TABLE shop.admin_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 actor_id uuid NOT NULL REFERENCES shop.local_users(id), action text NOT NULL,
 target text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON shop.admin_audit FROM PUBLIC;
