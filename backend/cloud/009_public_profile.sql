-- Additive. Apply before enabling the profile route. No email or role writes.
GRANT UPDATE (display_name) ON shop.local_users TO eshop_public_app;
DROP POLICY IF EXISTS eshop_public_profile_select ON shop.local_users;
CREATE POLICY eshop_public_profile_select ON shop.local_users FOR SELECT TO eshop_public_app USING (NOT blocked AND id=nullif(current_setting('eshop.profile_actor',true),'')::uuid);
DROP POLICY IF EXISTS eshop_public_profile_update ON shop.local_users;
CREATE POLICY eshop_public_profile_update ON shop.local_users FOR UPDATE TO eshop_public_app USING (NOT blocked AND id=nullif(current_setting('eshop.profile_actor',true),'')::uuid) WITH CHECK (NOT blocked AND id=nullif(current_setting('eshop.profile_actor',true),'')::uuid);
