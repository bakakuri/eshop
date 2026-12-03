-- A subtree and all of its products change their root together in one admin transaction.
-- Every other caller keeps immediate constraint checking.
ALTER TABLE shop.categories ALTER CONSTRAINT categories_parent_id_root_id_fkey DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE shop.product_details ALTER CONSTRAINT product_details_category_id_root_id_fkey DEFERRABLE INITIALLY IMMEDIATE;

-- Do not remove historical popularity as a side effect of deleting an empty root.
ALTER TABLE shop.catalog_category_view_days
 DROP CONSTRAINT catalog_category_view_days_root_id_fkey,
 ADD CONSTRAINT catalog_category_view_days_root_id_fkey FOREIGN KEY(root_id) REFERENCES shop.categories(id) ON DELETE RESTRICT;
ALTER TABLE shop.catalog_category_view_seen
 DROP CONSTRAINT catalog_category_view_seen_root_id_fkey,
 ADD CONSTRAINT catalog_category_view_seen_root_id_fkey FOREIGN KEY(root_id) REFERENCES shop.categories(id) ON DELETE RESTRICT;

GRANT DELETE ON shop.category_brands TO eshop_owner_runtime;
DROP POLICY IF EXISTS category_brands_owner_delete ON shop.category_brands;
CREATE POLICY category_brands_owner_delete ON shop.category_brands FOR DELETE TO eshop_owner_runtime USING (true);
