-- Public listings use GEL instead of GBP, without changing numeric prices.
-- No order, inquiry snapshot, payment, accepted quote or historic alert is rewritten.
BEGIN;
SET LOCAL lock_timeout='5s';
SELECT pg_advisory_xact_lock(406000);

CREATE OR REPLACE FUNCTION shop.storefront_gel_currency() RETURNS trigger
 LANGUAGE plpgsql SET search_path=''
AS $$
BEGIN
 IF NEW.payload->>'currency'='GBP' THEN
  NEW.payload:=jsonb_set(NEW.payload,'{currency}','"GEL"'::jsonb);
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION shop.storefront_gel_currency() FROM PUBLIC;
DROP TRIGGER IF EXISTS storefront_gel_currency ON shop.catalog_products;
CREATE TRIGGER storefront_gel_currency BEFORE INSERT OR UPDATE OF payload ON shop.catalog_products
 FOR EACH ROW EXECUTE FUNCTION shop.storefront_gel_currency();
UPDATE shop.catalog_products SET payload=jsonb_set(payload,'{currency}','"GEL"'::jsonb) WHERE currency='GBP';

-- Live seller delivery tariffs use the same denomination as the listing.
-- Keep an existing explicit GEL tariff intact; scheduled/negotiated quotes are separate.
LOCK TABLE shop.store_city_delivery_rates IN SHARE ROW EXCLUSIVE MODE;
UPDATE shop.store_city_delivery_rates a SET currency='GEL'
 WHERE a.currency='GBP' AND NOT EXISTS (SELECT 1 FROM shop.store_city_delivery_rates g
  WHERE g.store_id=a.store_id AND g.country=a.country AND g.city_key=a.city_key AND g.method=a.method AND g.currency='GEL');

COMMIT;
