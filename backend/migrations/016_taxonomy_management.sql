-- A subtree and all of its products change their root together in one admin transaction.
-- Every other caller keeps immediate constraint checking.
ALTER TABLE shop.categories ALTER CONSTRAINT categories_parent_id_root_id_fkey DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE shop.product_details ALTER CONSTRAINT product_details_category_id_root_id_fkey DEFERRABLE INITIALLY IMMEDIATE;
