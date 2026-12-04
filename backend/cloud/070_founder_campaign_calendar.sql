BEGIN;
CREATE TABLE shop.founder_campaigns(
 banner_id uuid PRIMARY KEY REFERENCES shop.home_banners(id) ON DELETE RESTRICT,
 seller_offer_id uuid UNIQUE REFERENCES shop.seller_offers(id) ON DELETE RESTRICT,
 product_id text,
 currency text CHECK(currency IN ('GEL','GBP','EUR','USD')),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 100),
 starts_at timestamptz NOT NULL,
 ends_at timestamptz NOT NULL CHECK(ends_at>starts_at AND ends_at<=starts_at+interval '180 days'),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 CHECK((seller_offer_id IS NOT NULL AND product_id IS NULL AND currency IS NULL) OR
       (seller_offer_id IS NULL AND product_id IS NOT NULL AND currency IS NOT NULL))
);
ALTER TABLE shop.founder_campaigns ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.founder_campaigns FROM PUBLIC,eshop_public_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON shop.founder_campaigns TO eshop_owner_runtime;
CREATE POLICY founder_campaign_owner ON shop.founder_campaigns TO eshop_owner_runtime USING (true) WITH CHECK(true);

CREATE FUNCTION shop.guard_campaign_schedule() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
  IF TG_TABLE_NAME='home_banners' THEN
   IF (NEW.starts_at,NEW.ends_at,NEW.enabled,NEW.action_type,NEW.action_target) IS NOT DISTINCT FROM
      (OLD.starts_at,OLD.ends_at,OLD.enabled,OLD.action_type,OLD.action_target) THEN RETURN NEW; END IF;
  ELSIF (NEW.starts_at,NEW.ends_at,NEW.enabled) IS NOT DISTINCT FROM
        (OLD.starts_at,OLD.ends_at,OLD.enabled) THEN RETURN NEW;
  END IF;
 END IF;
 IF (TG_TABLE_NAME='home_banners' AND EXISTS(SELECT 1 FROM shop.founder_campaigns x WHERE x.banner_id=OLD.id))
  OR (TG_TABLE_NAME='seller_offers' AND EXISTS(SELECT 1 FROM shop.founder_campaigns x WHERE x.seller_offer_id=OLD.id))
 THEN RAISE EXCEPTION 'campaign_schedule_managed' USING ERRCODE='P0001'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER founder_campaign_banner_schedule BEFORE DELETE OR UPDATE OF starts_at,ends_at,enabled,action_type,action_target
 ON shop.home_banners FOR EACH ROW WHEN (true) EXECUTE FUNCTION shop.guard_campaign_schedule();
CREATE TRIGGER founder_campaign_seller_schedule BEFORE DELETE OR UPDATE OF starts_at,ends_at,enabled
 ON shop.seller_offers FOR EACH ROW WHEN (true) EXECUTE FUNCTION shop.guard_campaign_schedule();
REVOKE ALL ON FUNCTION shop.guard_campaign_schedule() FROM PUBLIC,eshop_public_app,eshop_owner_runtime;

CREATE FUNCTION shop.campaign_banner_eligible(p_banner uuid) RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT NOT EXISTS (
   SELECT 1 FROM shop.founder_campaigns c WHERE c.banner_id=p_banner AND (
      (c.product_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM shop.catalog_products p JOIN shop.product_details d ON d.product_id=p.id
       JOIN shop.seller_stores s ON s.id=d.seller_id JOIN shop.local_users u ON u.id=s.owner_id
       WHERE p.id=c.product_id AND shop.storefront_public_product(p.id) AND NOT u.blocked
         AND NOT (p.payload?'testBatch') AND p.payload->>'currency'=c.currency
      )) OR
      (c.seller_offer_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM shop.seller_offers o WHERE o.id=c.seller_offer_id AND o.enabled
         AND o.starts_at<=statement_timestamp() AND o.ends_at>statement_timestamp()
      ))
   )
 )
$$;
REVOKE ALL ON FUNCTION shop.campaign_banner_eligible(uuid) FROM PUBLIC,eshop_owner_runtime;
GRANT EXECUTE ON FUNCTION shop.campaign_banner_eligible(uuid) TO eshop_public_app;
COMMIT;
