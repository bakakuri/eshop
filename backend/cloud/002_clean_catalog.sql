-- One-time reset on the initially empty hosted shop. Never run automatically.
BEGIN;
LOCK TABLE shop.catalog_products,shop.categories,shop.brands,shop.local_orders,shop.b2b_purchase_requests,shop.b2b_rfqs IN SHARE ROW EXCLUSIVE MODE;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM shop.local_orders) OR EXISTS(SELECT 1 FROM shop.b2b_purchase_requests) OR EXISTS(SELECT 1 FROM shop.b2b_rfqs) THEN RAISE EXCEPTION 'Existing transaction history: reset aborted'; END IF;
END $$;
DELETE FROM shop.b2b_tiers;
DELETE FROM shop.catalog_products;
DELETE FROM shop.categories WHERE parent_id IS NOT NULL;
DELETE FROM shop.brands;
COMMIT;
