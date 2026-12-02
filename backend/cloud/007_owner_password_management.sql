CREATE TABLE shop.owner_admin_sessions (
 user_id uuid NOT NULL REFERENCES shop.local_users(id) ON DELETE CASCADE,
 sign_in_hash text NOT NULL CHECK(sign_in_hash ~ '^[0-9a-f]{64}$'),
 elevation_hash text NOT NULL CHECK(elevation_hash ~ '^[0-9a-f]{64}$'),
 expires_at timestamptz NOT NULL,
 PRIMARY KEY(user_id,sign_in_hash)
);
ALTER TABLE shop.owner_admin_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.owner_admin_sessions FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON shop.owner_admin_sessions TO eshop_public_app;
CREATE POLICY eshop_elevation_session_access ON shop.owner_admin_sessions TO eshop_public_app USING (true) WITH CHECK (true);
CREATE POLICY eshop_public_assigned_staff_read ON shop.local_users FOR SELECT TO eshop_public_app USING (role IN ('catalog_manager','order_manager') AND NOT blocked AND current_setting('eshop.public_founder_v1',true)='on');
CREATE ROLE eshop_owner_runtime NOLOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 3;
GRANT eshop_app TO eshop_owner_runtime;
