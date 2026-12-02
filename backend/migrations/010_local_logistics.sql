CREATE TABLE shop.delivery_addresses (
 id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES shop.local_users(id),
 recipient text NOT NULL CHECK(length(recipient) BETWEEN 1 AND 100),
 street text NOT NULL CHECK(length(street) BETWEEN 1 AND 200),
 city text NOT NULL CHECK(length(city) BETWEEN 1 AND 100),
 postal_code text NOT NULL CHECK(length(postal_code) BETWEEN 1 AND 20),
 country text NOT NULL CHECK(country ~ '^[A-Z]{2}$'),active boolean NOT NULL DEFAULT true
);
CREATE INDEX delivery_addresses_owner ON shop.delivery_addresses(user_id);
CREATE TABLE shop.delivery_zones (
 id uuid PRIMARY KEY,name text NOT NULL,country text NOT NULL UNIQUE CHECK(country='*' OR country ~ '^[A-Z]{2}$'),active boolean NOT NULL DEFAULT true
);
CREATE TABLE shop.delivery_rates (
 zone_id uuid NOT NULL REFERENCES shop.delivery_zones(id),method text NOT NULL CHECK(method IN ('courier','post','express')),
 pence integer NOT NULL CHECK(pence BETWEEN 0 AND 10000000),active boolean NOT NULL DEFAULT true,PRIMARY KEY(zone_id,method)
);
INSERT INTO shop.delivery_zones VALUES('00000000-0000-4000-8000-000000000001','Local test default','*',true);
INSERT INTO shop.delivery_rates VALUES('00000000-0000-4000-8000-000000000001','courier',0,true),('00000000-0000-4000-8000-000000000001','post',0,true),('00000000-0000-4000-8000-000000000001','express',1000,true);
CREATE TABLE shop.logistics_warehouses (
 id uuid PRIMARY KEY,name text NOT NULL,address text NOT NULL,active boolean NOT NULL DEFAULT true
);
CREATE TABLE shop.logistics_couriers (
 id uuid PRIMARY KEY,name text NOT NULL,active boolean NOT NULL DEFAULT true
);
CREATE TABLE shop.order_delivery (
 order_id uuid PRIMARY KEY REFERENCES shop.local_orders(id),address_snapshot jsonb,
 zone_id uuid NOT NULL REFERENCES shop.delivery_zones(id),method text NOT NULL,rate_pence integer NOT NULL CHECK(rate_pence>=0)
);
CREATE TABLE shop.shipments (
 id uuid PRIMARY KEY,order_id uuid NOT NULL REFERENCES shop.local_orders(id),seller_id uuid REFERENCES shop.seller_stores(id),
 tracking text NOT NULL UNIQUE,status text NOT NULL DEFAULT 'processing' CHECK(status IN ('processing','prepared','shipped','delivered','cancelled')),
 warehouse_id uuid REFERENCES shop.logistics_warehouses(id),courier_id uuid REFERENCES shop.logistics_couriers(id),
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(id,order_id)
);
CREATE UNIQUE INDEX shipment_seller_order ON shop.shipments(order_id,seller_id) WHERE seller_id IS NOT NULL;
CREATE UNIQUE INDEX shipment_platform_order ON shop.shipments(order_id) WHERE seller_id IS NULL;
CREATE TABLE shop.shipment_lines (
 shipment_id uuid NOT NULL,order_id uuid NOT NULL,line_key text NOT NULL,
 PRIMARY KEY(order_id,line_key),FOREIGN KEY(shipment_id,order_id) REFERENCES shop.shipments(id,order_id),FOREIGN KEY(order_id,line_key) REFERENCES shop.local_order_lines(order_id,line_key)
);
CREATE TABLE shop.shipment_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,shipment_id uuid NOT NULL REFERENCES shop.shipments(id),
 status text NOT NULL,note text NOT NULL DEFAULT '',actor_id uuid NOT NULL REFERENCES shop.local_users(id),created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE shop.return_inspections (
 order_id uuid NOT NULL,line_key text NOT NULL,accepted_quantity integer NOT NULL CHECK(accepted_quantity>=0),
 condition text NOT NULL CHECK(condition IN ('resellable','damaged')),note text NOT NULL,actor_id uuid NOT NULL REFERENCES shop.local_users(id),created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(order_id,line_key),FOREIGN KEY(order_id,line_key) REFERENCES shop.local_order_lines(order_id,line_key),
 CHECK(condition='resellable' OR accepted_quantity=0)
);
REVOKE ALL ON shop.delivery_addresses,shop.delivery_zones,shop.delivery_rates,shop.logistics_warehouses,shop.logistics_couriers,shop.order_delivery,shop.shipments,shop.shipment_lines,shop.shipment_events,shop.return_inspections FROM PUBLIC;
