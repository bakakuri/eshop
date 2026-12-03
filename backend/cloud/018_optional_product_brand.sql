-- Unbranded products have no brand row; named brands retain their existing foreign-key validation.
ALTER TABLE shop.product_details ALTER COLUMN brand_id DROP NOT NULL;
