BEGIN;
CREATE TABLE shop.catalog_price_observations (
 product_id text NOT NULL REFERENCES shop.catalog_products(id) ON DELETE CASCADE,
 observed_at timestamptz NOT NULL,
 price numeric(14,2) NOT NULL CHECK (price>=0),
 currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),
 kind text NOT NULL CHECK(kind IN ('baseline','price_change')),
 PRIMARY KEY(product_id,observed_at)
);
CREATE TABLE shop.catalog_bundle_components (
 product_id text NOT NULL REFERENCES shop.catalog_products(id) ON DELETE CASCADE,
 component_id text NOT NULL REFERENCES shop.catalog_products(id) ON DELETE CASCADE,
 position integer NOT NULL CHECK(position BETWEEN 1 AND 6),
 PRIMARY KEY(product_id,component_id),
 UNIQUE(product_id,position),
 CHECK(product_id<>component_id)
);
CREATE TABLE shop.catalog_brand_size_guides (
 category_id text NOT NULL REFERENCES shop.categories(id) ON DELETE CASCADE,
 brand_id bigint NOT NULL REFERENCES shop.brands(id) ON DELETE CASCADE,
 measurements jsonb NOT NULL CHECK (jsonb_typeof(measurements)='array' AND octet_length(measurements::text) BETWEEN 4 AND 8400),
 updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 PRIMARY KEY(category_id,brand_id)
);
ALTER TABLE shop.catalog_price_observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.catalog_bundle_components ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.catalog_brand_size_guides ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.catalog_price_observations,shop.catalog_bundle_components,shop.catalog_brand_size_guides FROM PUBLIC,eshop_public_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON shop.catalog_bundle_components,shop.catalog_brand_size_guides TO eshop_owner_runtime;
CREATE POLICY product_bundles_founder ON shop.catalog_bundle_components FOR ALL TO eshop_owner_runtime
 USING(shop.storefront_founder(nullif(current_setting('eshop.product_guides_actor',true),'')::uuid));
CREATE POLICY product_guides_founder ON shop.catalog_brand_size_guides FOR ALL TO eshop_owner_runtime
 USING(shop.storefront_founder(nullif(current_setting('eshop.product_guides_actor',true),'')::uuid));

CREATE FUNCTION shop.catalog_guide_visible(p_product text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT shop.storefront_public_product(p_product) AND EXISTS(
  SELECT 1 FROM shop.product_details d JOIN shop.catalog_products p ON p.id=d.product_id
  LEFT JOIN shop.seller_stores s ON s.id=d.seller_id
  LEFT JOIN shop.local_users u ON u.id=s.owner_id
  WHERE d.product_id=p_product AND NOT (p.payload?'testBatch')
   AND lower(left(btrim(p.title),9)) NOT IN ('[სატესტო]')
   AND (d.seller_id IS NULL OR (s.status='approved' AND NOT u.blocked
    AND (u.role IN ('customer','catalog_manager','order_manager') OR (u.role='admin' AND u.is_founder))))
 )
$$;
REVOKE ALL ON FUNCTION shop.catalog_guide_visible(text) FROM PUBLIC,eshop_public_app;

-- This is the first actual price observation. No dates before installation are invented.
INSERT INTO shop.catalog_price_observations(product_id,observed_at,price,currency,kind)
 SELECT id,statement_timestamp(),price,currency,'baseline' FROM shop.catalog_products p
 WHERE p.status='active' AND shop.catalog_guide_visible(p.id);

CREATE FUNCTION shop.observe_catalog_price() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE prior record; live record; seen_at timestamptz;
BEGIN
 IF TG_OP='UPDATE' AND NEW.price=OLD.price AND NEW.currency=OLD.currency AND NEW.status=OLD.status THEN RETURN NULL; END IF;
 IF NOT shop.catalog_guide_visible(NEW.id) THEN RETURN NULL; END IF;
 SELECT p.price,p.currency INTO live FROM shop.catalog_products p WHERE p.id=NEW.id;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT h.price,h.currency,h.observed_at INTO prior FROM shop.catalog_price_observations h WHERE h.product_id=NEW.id ORDER BY h.observed_at DESC LIMIT 1;
 IF FOUND AND prior.price=live.price AND prior.currency=live.currency THEN RETURN NULL; END IF;
 seen_at:=greatest(clock_timestamp(),prior.observed_at+interval '1 microsecond');
 INSERT INTO shop.catalog_price_observations(product_id,observed_at,price,currency,kind)
 VALUES(NEW.id,seen_at,live.price,live.currency,CASE WHEN prior.observed_at IS NULL THEN 'baseline' ELSE 'price_change' END);
 -- Keep the recent window plus its last preceding observation (for an unchanged price).
 DELETE FROM shop.catalog_price_observations h WHERE h.product_id=NEW.id AND h.observed_at<seen_at-interval '60 days'
  AND h.observed_at<(SELECT max(k.observed_at) FROM shop.catalog_price_observations k WHERE k.product_id=NEW.id AND k.observed_at<seen_at-interval '60 days');
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION shop.observe_catalog_price() FROM PUBLIC,eshop_public_app;
CREATE CONSTRAINT TRIGGER observe_catalog_price AFTER INSERT OR UPDATE ON shop.catalog_products
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION shop.observe_catalog_price();

CREATE FUNCTION shop.catalog_bundle_eligible(p_product text,p_component text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT p_product<>p_component AND shop.catalog_guide_visible(p_product) AND shop.catalog_guide_visible(p_component)
  AND EXISTS(SELECT 1 FROM shop.product_details a JOIN shop.product_details b ON b.seller_id=a.seller_id
  JOIN shop.catalog_products p ON p.id=a.product_id JOIN shop.catalog_products q ON q.id=b.product_id AND q.currency=p.currency
  WHERE a.product_id=p_product AND b.product_id=p_component AND a.seller_id IS NOT NULL)
$$;
REVOKE ALL ON FUNCTION shop.catalog_bundle_eligible(text,text) FROM PUBLIC,eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.catalog_bundle_eligible(text,text) TO eshop_owner_runtime;
GRANT EXECUTE ON FUNCTION shop.storefront_founder(uuid) TO eshop_owner_runtime;

CREATE FUNCTION shop.storefront_product_guides(p_id text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT jsonb_build_object(
   'history',coalesce((SELECT jsonb_agg(x ORDER BY x."observedAt" DESC) FROM (
     SELECT h.observed_at "observedAt",h.price,h.currency,h.kind FROM shop.catalog_price_observations h
     WHERE h.product_id=p_id AND h.observed_at>=statement_timestamp()-interval '30 days'
     ORDER BY h.observed_at DESC LIMIT 120
   ) x),'[]'::jsonb),
   'moreHistory',(SELECT count(*)>120 FROM (SELECT 1 FROM shop.catalog_price_observations h
     WHERE h.product_id=p_id AND h.observed_at>=statement_timestamp()-interval '30 days' LIMIT 121) h),
   'firstObservationAt',(SELECT min(h.observed_at) FROM shop.catalog_price_observations h WHERE h.product_id=p_id),
   'components',coalesce((SELECT jsonb_agg(x ORDER BY x.position) FROM (
    SELECT p.id,p.title,p.price,p.currency,b.position,
      (i.on_hand>i.reserved) AS "inStock",
      (EXISTS(SELECT 1 FROM shop.option_groups g WHERE g.product_id=p.id) OR EXISTS(SELECT 1 FROM shop.variants v WHERE v.product_id=p.id)
       OR CASE WHEN jsonb_typeof(p.payload->'optionGroups')='array' THEN jsonb_array_length(p.payload->'optionGroups')>0 ELSE false END) AS "hasOptions"
    FROM shop.catalog_bundle_components b JOIN shop.catalog_products p ON p.id=b.component_id
    JOIN shop.product_inventory i ON i.product_id=p.id
    WHERE b.product_id=p_id AND shop.catalog_bundle_eligible(p_id,p.id) ORDER BY b.position LIMIT 6
   ) x),'[]'::jsonb),
   'sizeGuide',(SELECT jsonb_build_object('brand',b.name,'category',a.title,'rows',g.measurements)
    FROM shop.brands b JOIN shop.product_details d ON d.brand_id=b.id
    JOIN LATERAL (WITH RECURSIVE tree AS (
     SELECT c.id,c.title,c.parent_id,0 AS depth FROM shop.categories c WHERE c.id=d.category_id
     UNION ALL SELECT c.id,c.title,c.parent_id,t.depth+1 FROM shop.categories c JOIN tree t ON t.parent_id=c.id AND t.depth<20
    ) SELECT * FROM tree) a ON TRUE
    JOIN shop.catalog_brand_size_guides g ON g.brand_id=b.id AND g.category_id=a.id
    WHERE d.product_id=p_id AND b.enabled ORDER BY a.depth LIMIT 1)
 )
 WHERE shop.catalog_guide_visible(p_id)
$$;
REVOKE ALL ON FUNCTION shop.storefront_product_guides(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.storefront_product_guides(text) TO eshop_public_app;
COMMIT;
