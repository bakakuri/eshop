BEGIN;
ALTER TABLE shop.local_media ALTER COLUMN content DROP NOT NULL;
ALTER TABLE shop.local_media ADD COLUMN IF NOT EXISTS object_size integer;
ALTER TABLE shop.local_media ADD COLUMN IF NOT EXISTS object_thumb_size integer;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='local_media_blob_or_object' AND conrelid='shop.local_media'::regclass) THEN
  ALTER TABLE shop.local_media ADD CONSTRAINT local_media_blob_or_object CHECK(
   (content IS NOT NULL AND object_size IS NULL AND object_thumb_size IS NULL)
   OR (content IS NULL AND object_size IS NOT NULL AND object_size BETWEEN 1 AND 8388608 AND
     (object_thumb_size IS NULL OR object_thumb_size BETWEEN 1 AND 8388608))
  );
 END IF;
END $$;
COMMIT;
