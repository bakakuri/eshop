-- V40.1: private catalog relations. No public client writes.
CREATE TABLE shop.categories (
 id text PRIMARY KEY, parent_id text REFERENCES shop.categories(id), root_id text NOT NULL REFERENCES shop.categories(id) DEFERRABLE INITIALLY DEFERRED,
 title text NOT NULL CHECK(length(title)>0), image text NOT NULL DEFAULT '', position integer NOT NULL CHECK(position>=0),
 CHECK ((parent_id IS NULL AND root_id=id) OR (parent_id IS NOT NULL AND root_id<>id AND parent_id<>id)),
 UNIQUE(id,root_id), FOREIGN KEY(parent_id,root_id) REFERENCES shop.categories(id,root_id)
);
CREATE INDEX categories_parent_idx ON shop.categories(parent_id,position);
CREATE TABLE shop.brands (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name text NOT NULL UNIQUE CHECK(length(name)>0));
CREATE TABLE shop.product_details (
 product_id text PRIMARY KEY REFERENCES shop.catalog_products(id) ON DELETE CASCADE,
 root_id text NOT NULL REFERENCES shop.categories(id), category_id text NOT NULL,
 brand_id bigint NOT NULL REFERENCES shop.brands(id), sku text NOT NULL,
 is_demo boolean NOT NULL DEFAULT true, FOREIGN KEY(category_id,root_id) REFERENCES shop.categories(id,root_id)
);
CREATE INDEX product_details_category_idx ON shop.product_details(category_id);
CREATE INDEX product_details_brand_idx ON shop.product_details(brand_id);
CREATE TABLE shop.product_images (
 product_id text REFERENCES shop.catalog_products(id) ON DELETE CASCADE, position integer CHECK(position>=0), path text NOT NULL CHECK(length(path)>0), PRIMARY KEY(product_id,position)
);
CREATE TABLE shop.option_groups (
 product_id text REFERENCES shop.catalog_products(id) ON DELETE CASCADE, group_id text, label text NOT NULL CHECK(length(label)>0),
 position integer NOT NULL CHECK(position>=0), PRIMARY KEY(product_id,group_id)
);
CREATE TABLE shop.option_values (
 product_id text, group_id text, value text CHECK(length(value)>0), position integer NOT NULL CHECK(position>=0),
 price_delta numeric(14,2), stock_limit integer CHECK(stock_limit>=0), image_paths text[],
 PRIMARY KEY(product_id,group_id,value), FOREIGN KEY(product_id,group_id) REFERENCES shop.option_groups(product_id,group_id) ON DELETE CASCADE
);
CREATE TABLE shop.variants (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 product_id text NOT NULL REFERENCES shop.catalog_products(id) ON DELETE CASCADE,
 options jsonb NOT NULL CHECK(jsonb_typeof(options)='object' AND options<>'{}'::jsonb),
 price numeric(14,2) CHECK(price>=0), old_price numeric(14,2) CHECK(old_price>=0),
 image_paths text[], UNIQUE(product_id,options), UNIQUE(id,product_id),
 CHECK(old_price IS NULL OR price IS NULL OR old_price>=price)
);
CREATE FUNCTION shop.validate_variant() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF (SELECT count(*) FROM jsonb_object_keys(NEW.options)) <> (SELECT count(*) FROM shop.option_groups WHERE product_id=NEW.product_id)
 OR EXISTS (SELECT 1 FROM jsonb_each(NEW.options) e WHERE jsonb_typeof(e.value)<>'string' OR NOT EXISTS
 (SELECT 1 FROM shop.option_values v WHERE v.product_id=NEW.product_id AND v.group_id=e.key AND v.value=e.value#>>'{}')) THEN
 RAISE EXCEPTION 'Invalid variant combination' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER validate_variant BEFORE INSERT OR UPDATE ON shop.variants FOR EACH ROW EXECUTE FUNCTION shop.validate_variant();
CREATE TABLE shop.product_inventory (
 product_id text PRIMARY KEY REFERENCES shop.catalog_products(id) ON DELETE CASCADE,
 on_hand integer NOT NULL CHECK(on_hand>=0), reserved integer NOT NULL DEFAULT 0 CHECK(reserved>=0 AND reserved<=on_hand),
 verified boolean NOT NULL DEFAULT false, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE shop.variant_inventory (
 variant_id bigint PRIMARY KEY, product_id text NOT NULL, on_hand integer NOT NULL CHECK(on_hand>=0),
 reserved integer NOT NULL DEFAULT 0 CHECK(reserved>=0 AND reserved<=on_hand), verified boolean NOT NULL DEFAULT false,
 FOREIGN KEY(variant_id,product_id) REFERENCES shop.variants(id,product_id) ON DELETE CASCADE
);
REVOKE ALL ON ALL TABLES IN SCHEMA shop FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA shop FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION shop.validate_variant() FROM PUBLIC;
-- Catalog relations intentionally remain private. Backend runtime receives SELECT only.
