BEGIN;
ALTER TABLE shop.storefront_rehearsal_orders ADD COLUMN handoff_required boolean NOT NULL DEFAULT false;
CREATE TABLE shop.storefront_rehearsal_handoffs (
 order_id uuid PRIMARY KEY REFERENCES shop.storefront_rehearsal_orders(id) ON DELETE CASCADE,
 digest text CHECK(digest ~ '^[0-9a-f]{64}$'),
 issued_at timestamptz NOT NULL,
 expires_at timestamptz NOT NULL CHECK(expires_at>issued_at),
 try_count integer NOT NULL DEFAULT 0 CHECK(try_count BETWEEN 0 AND 5),
 verified_at timestamptz,
 CHECK((digest IS NULL)=(verified_at IS NOT NULL))
);
ALTER TABLE shop.storefront_rehearsal_handoffs ENABLE ROW LEVEL SECURITY;
CREATE POLICY rehearsal_handoff_runtime ON shop.storefront_rehearsal_handoffs FOR ALL TO eshop_owner_runtime USING (true) WITH CHECK (true);
REVOKE ALL ON shop.storefront_rehearsal_handoffs FROM PUBLIC,eshop_public_app;
GRANT SELECT,INSERT,UPDATE ON shop.storefront_rehearsal_handoffs TO eshop_owner_runtime;
CREATE FUNCTION shop.rehearsal_handoff_guard() RETURNS trigger
 LANGUAGE plpgsql SET search_path=''
AS $$ BEGIN
 IF NEW.stage='delivered' AND OLD.stage<>'delivered' AND OLD.handoff_required
    AND NOT EXISTS(SELECT 1 FROM shop.storefront_rehearsal_handoffs h WHERE h.order_id=OLD.id AND h.verified_at IS NOT NULL)
 THEN RAISE EXCEPTION 'A verified receipt code is required' USING ERRCODE='PT432'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER rehearsal_handoff_guard BEFORE UPDATE OF stage ON shop.storefront_rehearsal_orders
 FOR EACH ROW EXECUTE FUNCTION shop.rehearsal_handoff_guard();
REVOKE ALL ON FUNCTION shop.rehearsal_handoff_guard() FROM PUBLIC;
COMMIT;
