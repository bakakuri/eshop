BEGIN;

-- Keep supplied evidence private; public/catalog roles see only the existing
-- verified flags via their established read paths.
CREATE TABLE shop.founder_stock_verification_log (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 product_id text NOT NULL,
 actor_id uuid NOT NULL,
 store_id uuid NOT NULL,
 sku text NOT NULL,
 evidence text NOT NULL CHECK (length(btrim(evidence)) BETWEEN 5 AND 300),
 snapshot jsonb NOT NULL,
 verified_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX founder_stock_verification_history ON shop.founder_stock_verification_log(product_id,verified_at DESC);
ALTER TABLE shop.founder_stock_verification_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.founder_stock_verification_log FROM PUBLIC,eshop_public_app,eshop_owner_runtime;

CREATE FUNCTION shop.founder_verify_stock(p_actor uuid,p_product text,p_expected jsonb,p_evidence text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE
 v_listing record;
 v_variants jsonb;
 v_revision text;
 v_current jsonb;
 v_variant_source jsonb;
 v_verified int;
BEGIN
 IF NOT shop.storefront_founder(p_actor) THEN RETURN jsonb_build_object('error','founder_required'); END IF;
 IF p_product IS NULL OR p_product !~ '^[a-z0-9][a-z0-9_-]{0,159}$' THEN
  RETURN jsonb_build_object('error','invalid'); END IF;
 IF p_expected IS NULL AND p_evidence IS NOT NULL THEN RETURN jsonb_build_object('error','invalid'); END IF;
 IF p_expected IS NOT NULL THEN
  IF jsonb_typeof(p_expected) IS DISTINCT FROM 'object' OR p_evidence IS NULL OR
     length(btrim(p_evidence)) NOT BETWEEN 5 AND 300 OR p_evidence ~ '[[:cntrl:]]' THEN
   RETURN jsonb_build_object('error','invalid');
  END IF;
  -- Match the lock order of listing writers (listing, then inventory/variants).
  PERFORM 1 FROM shop.catalog_products WHERE id=p_product FOR UPDATE;
  PERFORM 1 FROM shop.product_details WHERE product_id=p_product FOR UPDATE;
  PERFORM 1 FROM shop.product_inventory WHERE product_id=p_product FOR UPDATE;
  PERFORM 1 FROM shop.variants WHERE product_id=p_product ORDER BY id FOR UPDATE;
  PERFORM 1 FROM shop.variant_inventory WHERE product_id=p_product ORDER BY variant_id FOR UPDATE;
 END IF;

 SELECT p.title,p.payload,d.sku,d.seller_id,i.on_hand,i.reserved,i.verified
 INTO v_listing FROM shop.catalog_products p JOIN shop.product_details d ON d.product_id=p.id
 JOIN shop.product_inventory i ON i.product_id=p.id
 JOIN shop.seller_stores s ON s.id=d.seller_id AND s.status='approved'
 JOIN shop.local_users u ON u.id=s.owner_id AND NOT u.blocked
 WHERE p.id=p_product AND p.status='active' AND p.currency='GEL' AND p.price>0 AND NOT d.is_demo
  AND p.payload->'demo' IS DISTINCT FROM 'true'::jsonb
  AND NOT (p.payload ? 'testBatch')
  AND p.payload->'catalogStarter' IS DISTINCT FROM 'true'::jsonb
  AND p.payload->'catalogRetired' IS DISTINCT FROM 'true'::jsonb
  AND btrim(p.title) !~* '^\[(სატესტო|test|demo)\]'
  AND shop.storefront_public_product(p.id);
 IF NOT FOUND THEN RETURN jsonb_build_object('error','not_found'); END IF;

 IF EXISTS (SELECT 1 FROM shop.variants v LEFT JOIN shop.variant_inventory i
   ON i.variant_id=v.id AND i.product_id=v.product_id
   WHERE v.product_id=p_product AND v.enabled AND i.variant_id IS NULL)
 THEN RETURN jsonb_build_object('error','stock_data_missing'); END IF;
 IF (SELECT count(*) FROM shop.variants v WHERE v.product_id=p_product AND v.enabled)>200
 THEN RETURN jsonb_build_object('error','variant_limit'); END IF;

 SELECT coalesce(jsonb_agg(jsonb_build_object('id',v.id::text,'onHand',i.on_hand,'reserved',i.reserved) ORDER BY v.id),'[]'::jsonb),
        coalesce(jsonb_agg(jsonb_build_array(v.id::text,v.options) ORDER BY v.id),'[]'::jsonb)
 INTO v_variants,v_variant_source
 FROM shop.variants v JOIN shop.variant_inventory i ON i.variant_id=v.id AND i.product_id=v.product_id
 WHERE v.product_id=p_product AND v.enabled;

 v_revision:=encode(sha256(convert_to(jsonb_build_array(
  p_product,v_listing.seller_id,v_listing.sku,v_listing.title,
  shop.publication_fingerprint(v_listing.payload),v_variant_source
 )::text,'UTF8')),'hex');
 v_current:=jsonb_build_object('revision',v_revision,'onHand',v_listing.on_hand,'reserved',v_listing.reserved,'variants',v_variants);
 IF p_expected IS NULL THEN
  RETURN jsonb_build_object('ok',true,'productId',p_product,'title',v_listing.title,'sku',v_listing.sku,'verified',v_listing.verified,'expected',v_current);
 END IF;

 IF p_expected IS DISTINCT FROM v_current THEN RETURN jsonb_build_object('error','stock_changed'); END IF;
 IF v_listing.on_hand<=0 OR
   (EXISTS (SELECT 1 FROM shop.variants WHERE product_id=p_product)
    AND NOT EXISTS(SELECT 1 FROM jsonb_to_recordset(v_variants) AS x("onHand" int) WHERE x."onHand">0))
 THEN RETURN jsonb_build_object('error','no_stock'); END IF;
 -- Includes no edit to on-hand or reserved quantities.
 UPDATE shop.product_inventory SET verified=true,updated_at=clock_timestamp() WHERE product_id=p_product;
 UPDATE shop.variant_inventory i SET verified=(v.enabled AND i.on_hand>0)
 FROM shop.variants v WHERE v.id=i.variant_id AND v.product_id=p_product
   AND i.product_id=p_product AND i.verified IS DISTINCT FROM (v.enabled AND i.on_hand>0);
 SELECT count(*)::int INTO v_verified FROM shop.variant_inventory WHERE product_id=p_product AND verified;

 INSERT INTO shop.founder_stock_verification_log(product_id,actor_id,store_id,sku,evidence,snapshot)
 VALUES(p_product,p_actor,v_listing.seller_id,v_listing.sku,btrim(p_evidence),v_current);
 RETURN jsonb_build_object('ok',true,'productId',p_product,'verifiedVariants',v_verified);
END;
$$;
REVOKE ALL ON FUNCTION shop.founder_verify_stock(uuid,text,jsonb,text) FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
GRANT EXECUTE ON FUNCTION shop.founder_verify_stock(uuid,text,jsonb,text) TO eshop_owner_runtime;

-- A physical count only attests to the existing quantity. Additional units
-- are not verified automatically, including stock replenished after a return.
CREATE FUNCTION shop.revoke_grown_stock_verification() RETURNS trigger
 LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NEW.on_hand>OLD.on_hand THEN NEW.verified:=false; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER revoke_grown_product_stock_verification BEFORE UPDATE OF on_hand ON shop.product_inventory
 FOR EACH ROW EXECUTE FUNCTION shop.revoke_grown_stock_verification();
CREATE TRIGGER revoke_grown_variant_stock_verification BEFORE UPDATE OF on_hand ON shop.variant_inventory
 FOR EACH ROW EXECUTE FUNCTION shop.revoke_grown_stock_verification();
REVOKE ALL ON FUNCTION shop.revoke_grown_stock_verification() FROM PUBLIC,eshop_public_app,eshop_owner_runtime;

CREATE FUNCTION shop.revoke_changed_stock_identity() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_TABLE_NAME='product_details' THEN
  IF NEW.sku IS DISTINCT FROM OLD.sku OR NEW.seller_id IS DISTINCT FROM OLD.seller_id OR NEW.is_demo IS DISTINCT FROM OLD.is_demo THEN
   UPDATE shop.product_inventory SET verified=false,updated_at=clock_timestamp() WHERE product_id=NEW.product_id AND verified;
   UPDATE shop.variant_inventory SET verified=false WHERE product_id=NEW.product_id AND verified;
  END IF;
 ELSIF NEW.options IS DISTINCT FROM OLD.options OR NEW.enabled IS DISTINCT FROM OLD.enabled THEN
  UPDATE shop.variant_inventory SET verified=false WHERE variant_id=NEW.id AND product_id=NEW.product_id AND verified;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER revoke_changed_product_stock_identity AFTER UPDATE OF sku,seller_id,is_demo ON shop.product_details
 FOR EACH ROW EXECUTE FUNCTION shop.revoke_changed_stock_identity();
CREATE TRIGGER revoke_changed_variant_stock_identity AFTER UPDATE OF options,enabled ON shop.variants
 FOR EACH ROW EXECUTE FUNCTION shop.revoke_changed_stock_identity();
REVOKE ALL ON FUNCTION shop.revoke_changed_stock_identity() FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
COMMIT;
