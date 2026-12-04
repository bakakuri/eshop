BEGIN;
ALTER TABLE shop.local_media ADD COLUMN IF NOT EXISTS object_provider text;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='local_media_provider_valid' AND conrelid='shop.local_media'::regclass) THEN
  ALTER TABLE shop.local_media ADD CONSTRAINT local_media_provider_valid CHECK(
   object_provider IS NULL OR (object_size IS NOT NULL AND object_provider IN ('supabase','vercel'))
  );
 END IF;
END $$;
COMMIT;
