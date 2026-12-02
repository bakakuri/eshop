CREATE TABLE shop.seller_stores (
 id uuid PRIMARY KEY, owner_id uuid NOT NULL UNIQUE REFERENCES shop.local_users(id),
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 100),
 description text NOT NULL DEFAULT '' CHECK(length(description)<=1500),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','suspended')),
 commission_bps integer NOT NULL DEFAULT 1000 CHECK(commission_bps BETWEEN 0 AND 10000),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE shop.product_details ADD COLUMN seller_id uuid REFERENCES shop.seller_stores(id);
CREATE INDEX product_details_seller_idx ON shop.product_details(seller_id);
CREATE TABLE shop.seller_order_lines (
 order_id uuid NOT NULL, line_key text NOT NULL,
 seller_id uuid NOT NULL REFERENCES shop.seller_stores(id),
 gross_pence bigint NOT NULL CHECK(gross_pence>=0),
 discount_pence bigint NOT NULL CHECK(discount_pence BETWEEN 0 AND gross_pence),
 commission_bps integer NOT NULL CHECK(commission_bps BETWEEN 0 AND 10000),
 commission_pence bigint NOT NULL CHECK(commission_pence BETWEEN 0 AND gross_pence-discount_pence),
 PRIMARY KEY(order_id,line_key),
 FOREIGN KEY(order_id,line_key) REFERENCES shop.local_order_lines(order_id,line_key)
);
CREATE INDEX seller_order_lines_store_idx ON shop.seller_order_lines(seller_id,order_id);
REVOKE ALL ON shop.seller_stores,shop.seller_order_lines FROM PUBLIC;
