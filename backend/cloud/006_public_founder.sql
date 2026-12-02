ALTER TABLE shop.local_users ADD COLUMN is_founder boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX eshop_single_founder ON shop.local_users (is_founder) WHERE is_founder;
ALTER TABLE shop.local_users ADD CONSTRAINT eshop_founder_is_admin CHECK (NOT is_founder OR role='admin');
CREATE POLICY eshop_public_founder_read ON shop.local_users FOR SELECT TO eshop_public_app USING (is_founder AND role='admin' AND NOT blocked AND current_setting('eshop.public_founder_v1',true)='on');
