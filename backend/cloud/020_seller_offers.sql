-- Private announcements for approved seller workspaces; independent of home banners.
CREATE TABLE shop.seller_offers (
 id uuid PRIMARY KEY,
 title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 110),
 body text NOT NULL DEFAULT '' CHECK (char_length(body)<=280),
 cta text NOT NULL DEFAULT '' CHECK (char_length(cta)<=35),
 theme text NOT NULL DEFAULT 'violet' CHECK (theme IN ('violet','sunrise','linen')),
 image_hash text REFERENCES shop.local_media(hash),
 enabled boolean NOT NULL DEFAULT false,
 starts_at timestamptz,
 ends_at timestamptz,
 position integer NOT NULL CHECK (position>=0),
 updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 CHECK (starts_at IS NULL OR ends_at IS NULL OR starts_at<ends_at)
);
ALTER TABLE shop.seller_offers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.seller_offers FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON shop.seller_offers TO eshop_owner_runtime;
CREATE POLICY eshop_owner_seller_offers ON shop.seller_offers TO eshop_owner_runtime USING (true) WITH CHECK (true);
