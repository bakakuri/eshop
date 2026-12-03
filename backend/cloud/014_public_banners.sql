CREATE TABLE IF NOT EXISTS shop.home_banners (
  id uuid PRIMARY KEY,
  image_hash text NOT NULL REFERENCES shop.local_media(hash),
  eyebrow text NOT NULL CHECK (char_length(eyebrow)<=45),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 110),
  description text NOT NULL CHECK (char_length(description)<=180),
  cta text NOT NULL CHECK (char_length(cta) BETWEEN 1 AND 32),
  badge text NOT NULL CHECK (char_length(badge)<=18),
  theme text NOT NULL CHECK (theme IN ('hero-sale','hero-tech','hero-sport','hero-bags')),
  action_type text NOT NULL CHECK (action_type IN ('categories','category','product','offers','new','low-stock','external')),
  action_target text NOT NULL CHECK (char_length(action_target)<=600),
  enabled boolean NOT NULL DEFAULT false,
  position integer NOT NULL CHECK(position>=0),
  starts_at timestamptz,
  ends_at timestamptz,
  CHECK (starts_at IS NULL OR ends_at IS NULL OR starts_at<ends_at)
);
ALTER TABLE shop.home_banners ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.home_banners FROM PUBLIC;
GRANT SELECT ON shop.home_banners TO eshop_public_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON shop.home_banners TO eshop_owner_runtime;
DROP POLICY IF EXISTS eshop_public_home_banner ON shop.home_banners;
DROP POLICY IF EXISTS eshop_founder_home_banner ON shop.home_banners;
CREATE POLICY eshop_public_home_banner ON shop.home_banners FOR SELECT TO eshop_public_app USING
 (enabled AND (starts_at IS NULL OR starts_at<=statement_timestamp()) AND (ends_at IS NULL OR ends_at>statement_timestamp()));
CREATE POLICY eshop_founder_home_banner ON shop.home_banners TO eshop_owner_runtime USING (true) WITH CHECK (true);
-- Existing media archive operations can check banner references in protected and owner runtimes.
GRANT SELECT (image_hash) ON shop.home_banners TO eshop_app;
DROP POLICY IF EXISTS eshop_banner_archive_reference_check ON shop.home_banners;
CREATE POLICY eshop_banner_archive_reference_check ON shop.home_banners FOR SELECT TO eshop_app USING (true);
