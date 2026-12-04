BEGIN;
CREATE TABLE shop.seller_scheduled_publications (
 product_id text PRIMARY KEY REFERENCES shop.catalog_products(id) ON DELETE CASCADE,
 seller_id uuid NOT NULL REFERENCES shop.seller_stores(id) ON DELETE CASCADE,
 actor_id uuid NOT NULL REFERENCES shop.local_users(id) ON DELETE CASCADE,
 publish_at timestamptz NOT NULL,
 fingerprint text NOT NULL,
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','published','failed')),
 error text
);
ALTER TABLE shop.seller_scheduled_publications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.seller_scheduled_publications FROM PUBLIC,eshop_public_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON shop.seller_scheduled_publications TO eshop_owner_runtime;
CREATE POLICY seller_schedule_owner_runtime ON shop.seller_scheduled_publications TO eshop_owner_runtime USING (true) WITH CHECK(true);
CREATE INDEX seller_schedule_due ON shop.seller_scheduled_publications(publish_at, product_id) WHERE state='pending';

CREATE FUNCTION shop.seller_listing_quality(p_store uuid,p_product text) RETURNS text[]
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
 RETURN issues;
END $$;
REVOKE ALL ON FUNCTION shop.seller_listing_quality(uuid,text) FROM PUBLIC,eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.seller_listing_quality(uuid,text) TO eshop_owner_runtime;

CREATE FUNCTION shop.publish_due_seller_listings(p_limit integer DEFAULT 25) RETURNS integer
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE job record; changed integer:=0; issue text; current_fingerprint text;
BEGIN
 IF NOT pg_try_advisory_xact_lock(406000) THEN RETURN 0; END IF;
 FOR job IN SELECT * FROM shop.seller_scheduled_publications WHERE state='pending' AND publish_at<=clock_timestamp()
  ORDER BY publish_at,product_id LIMIT least(greatest(coalesce(p_limit,25),1),50) FOR UPDATE LOOP
  BEGIN
   issue:=NULL;
   PERFORM 1 FROM shop.local_users u JOIN shop.seller_stores s ON u.id=s.owner_id
   WHERE u.id=job.actor_id AND NOT u.blocked AND s.id=job.seller_id AND s.status='approved' FOR SHARE OF u,s;
   IF NOT FOUND THEN issue:='store'; ELSE
    PERFORM 1 FROM shop.product_inventory WHERE product_id=job.product_id FOR UPDATE;
    issue:=(shop.seller_listing_quality(job.seller_id,job.product_id))[1];
    SELECT md5(p.payload::text) INTO current_fingerprint FROM shop.catalog_products p
    JOIN shop.product_details d ON d.product_id=p.id WHERE p.id=job.product_id AND d.seller_id=job.seller_id;
    IF current_fingerprint IS DISTINCT FROM job.fingerprint THEN issue:=coalesce(issue,'listing_changed'); END IF;
   END IF;
   IF issue IS NULL THEN
    UPDATE shop.catalog_products SET payload=jsonb_set(payload,'{status}','"active"'::jsonb) WHERE id=job.product_id;
    INSERT INTO shop.admin_audit(actor_id,action,target) VALUES(job.actor_id,'seller.product.publish-scheduled',job.product_id);
    changed:=changed+1;
   END IF;
   UPDATE shop.seller_scheduled_publications SET state=CASE WHEN issue IS NULL THEN 'published' ELSE 'failed' END,error=issue
    WHERE product_id=job.product_id;
  EXCEPTION WHEN OTHERS THEN
   UPDATE shop.seller_scheduled_publications SET state='failed',error='retry' WHERE product_id=job.product_id;
  END;
 END LOOP;
 RETURN changed;
END $$;
REVOKE ALL ON FUNCTION shop.publish_due_seller_listings(integer) FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
COMMIT;
