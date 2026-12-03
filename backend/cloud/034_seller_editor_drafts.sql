CREATE TABLE IF NOT EXISTS shop.seller_editor_drafts (
 seller_id uuid NOT NULL REFERENCES shop.seller_stores(id) ON DELETE CASCADE,
 owner_id uuid NOT NULL REFERENCES shop.local_users(id) ON DELETE CASCADE,
 revision uuid NOT NULL,
 payload jsonb NOT NULL CHECK (jsonb_typeof(payload)='object' AND octet_length(payload::text)<=700000),
 updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 PRIMARY KEY(seller_id,owner_id)
);
ALTER TABLE shop.seller_editor_drafts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS seller_editor_owner ON shop.seller_editor_drafts;
CREATE POLICY seller_editor_owner ON shop.seller_editor_drafts TO eshop_owner_runtime
 USING (owner_id::text=current_setting('eshop.seller_editor_actor',true))
 WITH CHECK (owner_id::text=current_setting('eshop.seller_editor_actor',true));
REVOKE ALL ON shop.seller_editor_drafts FROM PUBLIC,eshop_public_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON shop.seller_editor_drafts TO eshop_owner_runtime;
