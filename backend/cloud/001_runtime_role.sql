
-- This role is deliberately NOLOGIN until the hosting owner provisions its password
-- using a secure credential-management flow. No browser receives this credential.
CREATE ROLE eshop_app NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 15;
GRANT USAGE ON SCHEMA shop TO eshop_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA shop TO eshop_app;
GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA shop TO eshop_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA shop TO eshop_app;
REVOKE ALL ON shop.schema_migrations FROM eshop_app;
GRANT SELECT ON shop.schema_migrations TO eshop_app;
REVOKE INSERT,UPDATE,DELETE ON shop.analytics_metadata FROM eshop_app;
REVOKE UPDATE,DELETE ON shop.test_financial_events,shop.test_seller_ledger,shop.test_invoices,shop.test_payment_attempts,shop.local_order_events,shop.shipment_events,shop.loyalty_events,shop.return_inspections,shop.admin_audit,shop.b2b_events,shop.communication_messages FROM eshop_app;
DO $$
DECLARE t record;
BEGIN
 FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='shop' LOOP
   EXECUTE format('ALTER TABLE shop.%I ENABLE ROW LEVEL SECURITY',t.tablename);
   EXECUTE format('CREATE POLICY eshop_backend_only ON shop.%I TO eshop_app USING (true) WITH CHECK (true)',t.tablename);
 END LOOP;
END $$;
