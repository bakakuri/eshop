CREATE TABLE shop.user_cart (
 user_id uuid NOT NULL REFERENCES shop.local_users(id) ON DELETE CASCADE,
 line_key text NOT NULL CHECK(length(line_key)<=4096),
 product_id text NOT NULL REFERENCES shop.catalog_products(id) ON DELETE CASCADE,
 quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 1000000),
 PRIMARY KEY(user_id,line_key)
);
CREATE TABLE shop.user_wishlist (
 user_id uuid NOT NULL REFERENCES shop.local_users(id) ON DELETE CASCADE,
 product_id text NOT NULL REFERENCES shop.catalog_products(id) ON DELETE CASCADE,
 PRIMARY KEY(user_id,product_id)
);
REVOKE ALL ON shop.user_cart,shop.user_wishlist FROM PUBLIC;
