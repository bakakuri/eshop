CREATE TABLE IF NOT EXISTS shop.category_brands (
 category_id text NOT NULL REFERENCES shop.categories(id),
 brand_id bigint NOT NULL REFERENCES shop.brands(id),
 PRIMARY KEY(category_id,brand_id)
);
ALTER TABLE shop.category_brands ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.category_brands FROM PUBLIC;
