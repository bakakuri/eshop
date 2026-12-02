-- One-time catalog reset; refuse to erase order or procurement history.
DO $$ BEGIN
 LOCK TABLE shop.catalog_products,shop.categories,shop.local_orders,shop.b2b_purchase_requests,shop.b2b_rfqs IN SHARE ROW EXCLUSIVE MODE;
 IF EXISTS(SELECT 1 FROM shop.local_orders) OR EXISTS(SELECT 1 FROM shop.b2b_purchase_requests) OR EXISTS(SELECT 1 FROM shop.b2b_rfqs) THEN RAISE EXCEPTION 'Catalog reset blocked by existing order or procurement history'; END IF;
 DELETE FROM shop.b2b_tiers;
 DELETE FROM shop.catalog_products;
 DELETE FROM shop.brands;
 DELETE FROM shop.categories WHERE parent_id IS NOT NULL;
END $$;
