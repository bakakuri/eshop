BEGIN;
SET LOCAL lock_timeout='5s';

-- A grouped inquiry owns one conversation and one commerce/hold record. The original
-- snapshot remains the immutable source of truth, and old single-item threads are untouched.
CREATE OR REPLACE FUNCTION shop.validate_purchase_chat_group() RETURNS trigger
 LANGUAGE plpgsql SET search_path='' AS $$
DECLARE
 items jsonb:=NEW.snapshot->'items'; line jsonb; item_ids text[]:=ARRAY[]::text[];
 unit_price numeric; units integer; subtotal numeric:=0; total_units integer:=0;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF OLD.snapshot ? 'items' AND NEW.snapshot IS DISTINCT FROM OLD.snapshot THEN
   RAISE EXCEPTION 'immutable purchase group snapshot' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
 END IF;
 IF items IS NULL THEN RETURN NEW; END IF;
 IF jsonb_typeof(items) IS DISTINCT FROM 'array' OR NEW.quantity<>1 OR
    NOT coalesce(NEW.snapshot->>'currency' IN ('GBP','EUR','GEL','USD'),false) OR
    NOT coalesce(NEW.snapshot->>'itemId' ~ '^group:[a-f0-9]{64}$',false) OR
    jsonb_typeof(NEW.snapshot->'price') IS DISTINCT FROM 'number' OR
    jsonb_typeof(NEW.snapshot->'quantity') IS DISTINCT FROM 'number' THEN
  RAISE EXCEPTION 'invalid purchase group' USING ERRCODE='23514';
 END IF;
 IF jsonb_array_length(items) NOT BETWEEN 2 AND 10 OR items#>>'{0,id}' IS DISTINCT FROM NEW.product_id
   THEN RAISE EXCEPTION 'invalid purchase group' USING ERRCODE='23514'; END IF;
 FOR line IN SELECT value FROM jsonb_array_elements(items) LOOP
  IF jsonb_typeof(line) IS DISTINCT FROM 'object' OR
    NOT coalesce(line->>'id' ~ '^[a-z0-9][a-z0-9_-]{0,159}$',false) OR
    coalesce(length(line->>'itemId'),0)=0 OR line->>'itemId'=ANY(item_ids) OR
    line->>'currency' IS DISTINCT FROM NEW.snapshot->>'currency' OR
    jsonb_typeof(line->'price') IS DISTINCT FROM 'number' OR
    jsonb_typeof(line->'quantity') IS DISTINCT FROM 'number' OR
    NOT coalesce(line->>'quantity' ~ '^[1-9][0-9]{0,6}$',false) OR
    jsonb_typeof(line->'selected') IS DISTINCT FROM 'array' OR
    NOT EXISTS (SELECT 1 FROM shop.product_details d JOIN shop.catalog_products p ON p.id=d.product_id
      WHERE d.product_id=line->>'id' AND d.seller_id=NEW.store_id AND p.status='active'
       AND NOT d.is_demo AND p.payload->'demo' IS DISTINCT FROM 'true'::jsonb AND EXISTS (
        WITH RECURSIVE ancestry AS (
         SELECT id,parent_id,enabled FROM shop.categories WHERE id=d.category_id
         UNION SELECT c.id,c.parent_id,c.enabled FROM shop.categories c JOIN ancestry a ON c.id=a.parent_id
        ) SELECT 1 FROM ancestry WHERE parent_id IS NULL AND NOT EXISTS (SELECT 1 FROM ancestry WHERE NOT enabled))) THEN
   RAISE EXCEPTION 'invalid purchase group line' USING ERRCODE='23514';
  END IF;
  unit_price:=(line->>'price')::numeric;
  units:=(line->>'quantity')::integer;
  IF unit_price NOT BETWEEN 0 AND 1000000 OR unit_price<>round(unit_price,2) OR units>1000000 THEN
   RAISE EXCEPTION 'invalid purchase group line amounts' USING ERRCODE='23514';
  END IF;
  item_ids:=array_append(item_ids,line->>'itemId');
  subtotal:=subtotal+unit_price*units;total_units:=total_units+units;
 END LOOP;
 IF subtotal>1000000000000 OR subtotal<>(NEW.snapshot->>'price')::numeric OR
    total_units<>(NEW.snapshot->>'quantity')::numeric THEN
  RAISE EXCEPTION 'invalid purchase group subtotal' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION shop.validate_purchase_chat_group() FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
DROP TRIGGER IF EXISTS validate_purchase_chat_group ON shop.purchase_chat_threads;
CREATE TRIGGER validate_purchase_chat_group BEFORE INSERT OR UPDATE OF snapshot ON shop.purchase_chat_threads
 FOR EACH ROW EXECUTE FUNCTION shop.validate_purchase_chat_group();

-- Preserve the audited implementation for each individual line. An internal subtransaction
-- rolls back all earlier successful lines if any later line cannot be reserved.
DO $$ BEGIN
 IF to_regprocedure('shop.purchase_chat_inventory_line(shop.purchase_chat_threads,text)') IS NULL THEN
  ALTER FUNCTION shop.purchase_chat_inventory(shop.purchase_chat_threads,text) RENAME TO purchase_chat_inventory_line;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION shop.purchase_chat_inventory(t shop.purchase_chat_threads, op text) RETURNS boolean
 LANGUAGE plpgsql SET search_path='' AS $$
DECLARE line jsonb; line_thread shop.purchase_chat_threads%ROWTYPE:=t;
BEGIN
 IF NOT (t.snapshot ? 'items') THEN RETURN shop.purchase_chat_inventory_line(t,op); END IF;
 FOR line IN SELECT value FROM jsonb_array_elements(t.snapshot->'items')
   ORDER BY (value->>'id') COLLATE "C",value->>'variantId',value->>'itemId'
 LOOP
  line_thread.product_id:=line->>'id';
  line_thread.quantity:=(line->>'quantity')::integer;
  line_thread.snapshot:=line;
  IF NOT shop.purchase_chat_inventory_line(line_thread,op) THEN
   IF op<>'reserve' THEN RAISE EXCEPTION 'purchase chat group release or commit failed'; END IF;
   RAISE EXCEPTION 'purchase chat group stock unavailable' USING ERRCODE='P0420';
  END IF;
 END LOOP;
 RETURN true;
EXCEPTION WHEN SQLSTATE 'P0420' THEN
 RETURN false;
END $$;
REVOKE ALL ON FUNCTION shop.purchase_chat_inventory(shop.purchase_chat_threads,text) FROM PUBLIC,eshop_public_app,eshop_owner_runtime;

COMMIT;
