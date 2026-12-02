CREATE TABLE shop.local_media (
 hash text PRIMARY KEY CHECK(hash ~ '^[0-9a-f]{64}$'),
 filename text NOT NULL CHECK(length(filename) BETWEEN 1 AND 180),
 content bytea NOT NULL CHECK(octet_length(content) BETWEEN 1 AND 8388608),
 width integer NOT NULL CHECK(width BETWEEN 1 AND 2048),
 height integer NOT NULL CHECK(height BETWEEN 1 AND 2048),
 archived boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(),
 created_by uuid NOT NULL REFERENCES shop.local_users(id)
);
ALTER TABLE shop.variants ADD COLUMN enabled boolean NOT NULL DEFAULT true;
REVOKE ALL ON shop.local_media FROM PUBLIC;
