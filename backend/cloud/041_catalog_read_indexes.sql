-- Additive indexes for the cursor scan and catalog/category and order variant joins.
-- Hosted tables are small at rollout; do not run a blocking build indefinitely.
SET LOCAL lock_timeout = '4s';
CREATE INDEX IF NOT EXISTS catalog_active_id_idx ON shop.catalog_products(id) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS product_details_root_category_idx ON shop.product_details(root_id,category_id);
CREATE INDEX IF NOT EXISTS categories_root_parent_idx ON shop.categories(root_id,parent_id);
CREATE INDEX IF NOT EXISTS local_order_lines_variant_product_idx ON shop.local_order_lines(variant_id,product_id) WHERE variant_id IS NOT NULL;
