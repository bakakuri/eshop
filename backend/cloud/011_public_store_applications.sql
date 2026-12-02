-- Public runtime can add its authenticated applicant's own pending store, never approve or edit one.
DROP POLICY IF EXISTS eshop_public_runtime ON shop.seller_stores;
DROP POLICY IF EXISTS eshop_public_store_catalog_read ON shop.seller_stores;
DROP POLICY IF EXISTS eshop_public_store_submit ON shop.seller_stores;
CREATE POLICY eshop_public_store_catalog_read ON shop.seller_stores FOR SELECT TO eshop_public_app USING (true);
GRANT INSERT (id,owner_id,name,description) ON shop.seller_stores TO eshop_public_app;
CREATE POLICY eshop_public_store_submit ON shop.seller_stores FOR INSERT TO eshop_public_app WITH CHECK
 (owner_id=nullif(current_setting('eshop.store_applicant',true),'')::uuid AND status='pending' AND commission_bps=1000);
