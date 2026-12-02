-- Local to the E-Shop application schema. It does not expose a Data API schema.
CREATE ROLE eshop_public_app NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 12;
GRANT USAGE ON SCHEMA shop TO eshop_public_app;
GRANT SELECT ON shop.categories, shop.catalog_products, shop.product_inventory, shop.product_details, shop.seller_stores, shop.variants, shop.variant_inventory, shop.option_groups, shop.option_values, shop.local_order_lines, shop.local_orders, shop.local_media TO eshop_public_app;
GRANT SELECT, INSERT ON shop.local_users TO eshop_public_app;
GRANT UPDATE (id) ON shop.local_users TO eshop_public_app;
GRANT SELECT, INSERT, DELETE ON shop.local_sessions TO eshop_public_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON shop.user_cart, shop.user_wishlist TO eshop_public_app;
GRANT SELECT, INSERT, UPDATE ON shop.public_auth_rate_limits TO eshop_public_app;
CREATE POLICY eshop_public_customer ON shop.local_users FOR ALL TO eshop_public_app USING (role='customer') WITH CHECK (role='customer');
DO $policies$
DECLARE r text;
BEGIN
 FOREACH r IN ARRAY ARRAY['categories','catalog_products','product_inventory','product_details','seller_stores','variants','variant_inventory','option_groups','option_values','local_order_lines','local_orders','local_media','local_sessions','user_cart','user_wishlist','public_auth_rate_limits'] LOOP
  EXECUTE format('CREATE POLICY eshop_public_runtime ON shop.%I TO eshop_public_app USING (true) WITH CHECK (true)',r);
 END LOOP;
END
$policies$;
-- Set the password and enable LOGIN separately. Never commit credentials.
