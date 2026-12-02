CREATE TABLE shop.local_orders (
 id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES shop.local_users(id),
 request_id uuid NOT NULL, request_payload jsonb NOT NULL,
 status text NOT NULL DEFAULT 'processing' CHECK(status IN ('processing','cancelled')),
 currency text NOT NULL CHECK(currency='GBP'),
 subtotal_pence bigint NOT NULL CHECK(subtotal_pence>=0),
 discount_pence bigint NOT NULL CHECK(discount_pence BETWEEN 0 AND subtotal_pence),
 shipping_pence bigint NOT NULL CHECK(shipping_pence>=0),
 total_pence bigint NOT NULL CHECK(total_pence=subtotal_pence-discount_pence+shipping_pence),
 shipping_method text NOT NULL CHECK(shipping_method IN ('courier','post','express')),
 created_at timestamptz NOT NULL DEFAULT now(), cancelled_at timestamptz,
 UNIQUE(user_id,request_id), CHECK((status='cancelled')=(cancelled_at IS NOT NULL))
);
CREATE INDEX local_orders_owner_idx ON shop.local_orders(user_id,created_at DESC);
CREATE TABLE shop.local_order_lines (
 order_id uuid NOT NULL REFERENCES shop.local_orders(id), line_key text NOT NULL,
 product_id text NOT NULL REFERENCES shop.catalog_products(id),
 variant_id bigint, options jsonb NOT NULL, title text NOT NULL, image text NOT NULL,
 quantity integer NOT NULL CHECK(quantity>0), unit_pence bigint NOT NULL CHECK(unit_pence>=0),
 PRIMARY KEY(order_id,line_key), FOREIGN KEY(variant_id,product_id) REFERENCES shop.variants(id,product_id)
);
CREATE INDEX local_order_lines_product_idx ON shop.local_order_lines(product_id);
CREATE TABLE shop.local_order_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, order_id uuid NOT NULL REFERENCES shop.local_orders(id),
 status text NOT NULL CHECK(status IN ('processing','cancelled')), created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON shop.local_orders,shop.local_order_lines,shop.local_order_events FROM PUBLIC;
