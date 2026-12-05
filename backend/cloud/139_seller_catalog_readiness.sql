BEGIN;

-- Return only timestamps, never the source text or inventory snapshot. A seller can
-- read only evidence recorded for that seller's current listing ownership.
CREATE FUNCTION shop.catalog_stock_evidence_times(p_actor uuid,p_store uuid,p_products text[])
RETURNS TABLE(product_id text,verified_at timestamptz,variants jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 WITH allowed AS MATERIALIZED (
  SELECT d.product_id,d.seller_id,d.sku
  FROM shop.product_details d JOIN shop.seller_stores s ON s.id=d.seller_id
   JOIN shop.local_users u ON u.id=s.owner_id
  WHERE cardinality(p_products) BETWEEN 1 AND 12000 AND d.product_id=ANY(p_products)
   AND (
    (p_store IS NULL AND shop.storefront_founder(p_actor)) OR
    (p_store=d.seller_id AND u.id=p_actor AND NOT u.blocked AND s.status='approved')
   )
 ), latest AS (
  SELECT DISTINCT ON (l.product_id) l.product_id,l.verified_at,l.snapshot
  FROM allowed a JOIN shop.founder_stock_verification_log l
   ON (l.product_id,l.store_id,l.sku)=(a.product_id,a.seller_id,a.sku)
  ORDER BY l.product_id,l.verified_at DESC,l.id DESC
 )
 SELECT l.product_id,l.verified_at,
  coalesce((SELECT jsonb_agg(v->>'id') FROM jsonb_array_elements(coalesce(l.snapshot->'variants','[]'::jsonb)) v
            WHERE v->>'id' IS NOT NULL AND coalesce((v->>'onHand')::int,0)>0),'[]'::jsonb)
 FROM latest l;
$$;
REVOKE ALL ON FUNCTION shop.catalog_stock_evidence_times(uuid,uuid,text[]) FROM PUBLIC,eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.catalog_stock_evidence_times(uuid,uuid,text[]) TO eshop_owner_runtime;
CREATE OR REPLACE FUNCTION shop.seller_listing_quality(p_store uuid,p_product text) RETURNS text[]
 LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=''
AS $$
DECLARE item record; issues text[]:='{}'; gallery jsonb;
BEGIN
 SELECT p.payload,p.status,d.is_demo,d.brand_id,d.category_id,i.on_hand,i.reserved INTO item
 FROM shop.catalog_products p JOIN shop.product_details d ON d.product_id=p.id
 LEFT JOIN shop.product_inventory i ON i.product_id=p.id
 WHERE d.seller_id=p_store AND p.id=p_product;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF item.status<>'draft' OR item.is_demo OR item.payload->'demo'='true'::jsonb THEN issues:=array_append(issues,'state'); END IF;
 IF length(btrim(coalesce(item.payload->>'title',''))) NOT BETWEEN 1 AND 160 THEN issues:=array_append(issues,'title'); END IF;
 IF (CASE WHEN jsonb_typeof(item.payload->'price')='number' THEN
   (item.payload->>'price')::numeric NOT BETWEEN 0 AND 1000000 OR trunc((item.payload->>'price')::numeric,2)<>(item.payload->>'price')::numeric
  ELSE true END) THEN issues:=array_append(issues,'price'); END IF;
 IF item.on_hand IS NULL OR item.on_hand<item.reserved THEN issues:=array_append(issues,'stock'); END IF;
 IF NOT EXISTS(WITH RECURSIVE a AS (
  SELECT id,parent_id,enabled FROM shop.categories WHERE id=item.category_id UNION
  SELECT c.id,c.parent_id,c.enabled FROM shop.categories c JOIN a ON c.id=a.parent_id
 ) SELECT 1 WHERE EXISTS(SELECT 1 FROM a WHERE parent_id IS NULL) AND NOT EXISTS(SELECT 1 FROM a WHERE NOT enabled))
 OR EXISTS(SELECT 1 FROM shop.categories WHERE parent_id=item.category_id) THEN issues:=array_append(issues,'category'); END IF;
 IF item.brand_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM shop.brands WHERE id=item.brand_id AND enabled) THEN issues:=array_append(issues,'brand'); END IF;
 gallery:=CASE WHEN jsonb_typeof(item.payload->'images')='array' AND item.payload->'images'<>'[]'::jsonb THEN item.payload->'images'
               WHEN jsonb_typeof(item.payload->'image')='string' THEN jsonb_build_array(item.payload->'image')
               ELSE '[]'::jsonb END;
 IF jsonb_array_length(gallery)=0 THEN issues:=array_append(issues,'photo_missing');
 ELSIF EXISTS(SELECT 1 FROM jsonb_array_elements_text(gallery) AS img(path)
  WHERE path IS NULL OR path !~ '^(?:[a-zA-Z0-9_-]+/)*[a-zA-Z0-9_-]+\.png$'
  OR (path LIKE 'media/%' AND NOT EXISTS(SELECT 1 FROM shop.local_media m WHERE m.hash=substring(path from '^media/([a-f0-9]{64})\.png$')
   AND NOT m.archived AND (m.seller_store_id IS NULL OR m.seller_store_id=p_store))))
 THEN issues:=array_append(issues,'photo_invalid'); END IF;
 IF (EXISTS(SELECT 1 FROM shop.option_groups g WHERE g.product_id=p_product)
     AND NOT EXISTS(SELECT 1 FROM shop.variants v WHERE v.product_id=p_product AND v.enabled))
    OR EXISTS(SELECT 1 FROM shop.variants v LEFT JOIN shop.variant_inventory i ON i.variant_id=v.id WHERE v.product_id=p_product AND v.enabled
     AND (i.variant_id IS NULL OR i.on_hand<i.reserved OR (SELECT count(*) FROM jsonb_object_keys(v.options))<>(SELECT count(*) FROM shop.option_groups WHERE product_id=p_product)
      OR EXISTS(SELECT 1 FROM jsonb_each_text(v.options) x(key,val) WHERE NOT EXISTS(
        SELECT 1 FROM shop.option_values ov WHERE ov.product_id=p_product AND ov.group_id=x.key AND ov.value=x.val))))
 THEN issues:=array_append(issues,'variant_invalid'); END IF;
 -- Keep already published listings and archived legacy listings unchanged.
 IF item.status='draft' THEN
  IF EXISTS(SELECT 1 FROM shop.variants v
    WHERE v.product_id=p_product AND v.enabled AND
    (v.price IS NULL OR v.price NOT BETWEEN 0.01 AND 1000000 OR v.old_price IS NULL OR v.old_price NOT BETWEEN v.price AND 1000000))
  THEN issues:=array_append(issues,'variant_price'); END IF;
  IF EXISTS(SELECT 1 FROM shop.variants v LEFT JOIN shop.variant_inventory i ON (i.variant_id,i.product_id)=(v.id,v.product_id)
    WHERE v.product_id=p_product AND v.enabled AND (i.variant_id IS NULL OR i.on_hand<i.reserved OR i.on_hand<0 OR i.reserved<0))
  THEN issues:=CASE WHEN 'variant_invalid'=ANY(issues) THEN array_replace(issues,'variant_invalid','variant_stock')||ARRAY['variant_invalid']
   ELSE array_append(issues,'variant_stock') END; END IF;
  IF EXISTS(SELECT 1 FROM shop.variants v WHERE v.product_id=p_product AND v.enabled
     AND coalesce(cardinality(v.image_paths),0)=0
     AND NOT EXISTS(SELECT 1 FROM shop.option_values ov WHERE ov.product_id=v.product_id
        AND v.options->>ov.group_id=ov.value AND cardinality(ov.image_paths)>0))
  THEN issues:=array_append(issues,'variant_photo'); END IF;
  IF EXISTS(SELECT 1 FROM shop.variants v CROSS JOIN LATERAL unnest(
     CASE WHEN cardinality(v.image_paths)>0 THEN v.image_paths ELSE ARRAY(
       SELECT path FROM shop.option_values ov CROSS JOIN LATERAL unnest(ov.image_paths) path
       WHERE ov.product_id=v.product_id AND v.options->>ov.group_id=ov.value) END) img(path)
     WHERE v.product_id=p_product AND v.enabled AND (path IS NULL OR path !~ '^(?:[a-zA-Z0-9_-]+/)*[a-zA-Z0-9_-]+\.png$'
      OR (path LIKE 'media/%' AND NOT EXISTS (SELECT 1 FROM shop.local_media m
       WHERE m.hash=substring(path from '^media/([a-f0-9]{64})\.png$') AND NOT m.archived AND (m.seller_store_id IS NULL OR m.seller_store_id=p_store)))))
  THEN issues:=array_append(issues,'variant_photo_invalid'); END IF;
 END IF;
 RETURN issues;
END $$;

COMMIT;
