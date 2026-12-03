ALTER TABLE shop.brands ADD COLUMN IF NOT EXISTS image_hash text REFERENCES shop.local_media(hash);
CREATE INDEX IF NOT EXISTS category_brand_image_ref ON shop.brands(image_hash) WHERE image_hash IS NOT NULL;
