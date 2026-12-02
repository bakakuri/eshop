-- Account-only lists and controls. The actor is assigned transaction-locally by the authenticated server.
GRANT SELECT, INSERT ON shop.delivery_addresses TO eshop_public_app;
GRANT UPDATE (recipient,street,city,postal_code,country,active) ON shop.delivery_addresses TO eshop_public_app;
GRANT SELECT ON shop.communication_notifications TO eshop_public_app;
GRANT UPDATE (read_at,archived_at) ON shop.communication_notifications TO eshop_public_app;
CREATE POLICY eshop_public_own_address ON shop.delivery_addresses TO eshop_public_app
 USING (user_id = nullif(current_setting('eshop.account_pages_actor',true),'')::uuid)
 WITH CHECK (user_id = nullif(current_setting('eshop.account_pages_actor',true),'')::uuid);
CREATE POLICY eshop_public_own_notices ON shop.communication_notifications TO eshop_public_app
 USING (user_id = nullif(current_setting('eshop.account_pages_actor',true),'')::uuid)
 WITH CHECK (user_id = nullif(current_setting('eshop.account_pages_actor',true),'')::uuid);
