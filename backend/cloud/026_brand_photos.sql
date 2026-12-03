ALTER TABLE shop.brands ADD COLUMN IF NOT EXISTS image_hash text REFERENCES shop.local_media(hash);
CREATE INDEX IF NOT EXISTS category_brand_image_ref ON shop.brands(image_hash) WHERE image_hash IS NOT NULL;

-- No asset bytes or seller metadata are introduced here. Existing media RLS and the
-- PNG endpoint continue to enforce visibility, and existing brand RLS hides disabled rows.
GRANT SELECT(image_hash) ON shop.brands TO eshop_public_app;
