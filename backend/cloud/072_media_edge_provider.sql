BEGIN;
ALTER TABLE shop.local_media DROP CONSTRAINT IF EXISTS local_media_provider_valid;
ALTER TABLE shop.local_media ADD CONSTRAINT local_media_provider_valid CHECK(
 object_provider IS NULL OR (object_size IS NOT NULL AND object_provider IN ('supabase','vercel','supabase-edge'))
);
COMMIT;
