BEGIN;
CREATE TABLE shop.catalog_funnel_views (
 viewer_key bytea NOT NULL CHECK(octet_length(viewer_key)=32),
 product_id text NOT NULL REFERENCES shop.catalog_products(id) ON DELETE CASCADE,
 day_utc date NOT NULL,
 viewed_at timestamptz NOT NULL,
 cart_at timestamptz CHECK(cart_at>=viewed_at),
 PRIMARY KEY(viewer_key,product_id,day_utc)
);
CREATE INDEX catalog_funnel_date ON shop.catalog_funnel_views(day_utc);
CREATE TABLE shop.catalog_funnel_config (
 id boolean PRIMARY KEY DEFAULT true CHECK (id),
 started_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 pepper bytea NOT NULL DEFAULT (uuid_send(gen_random_uuid())||uuid_send(gen_random_uuid())),
 purged_at timestamptz
);
INSERT INTO shop.catalog_funnel_config DEFAULT VALUES;
ALTER TABLE shop.catalog_funnel_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.catalog_funnel_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.catalog_funnel_views,shop.catalog_funnel_config FROM PUBLIC,eshop_public_app,eshop_owner_runtime;

-- These measurements contain neither account IDs nor session or network identifiers.
CREATE FUNCTION shop.catalog_funnel_key(p_actor uuid) RETURNS bytea
 LANGUAGE sql STABLE SET search_path=''
AS $$ SELECT sha256(pepper||uuid_send(p_actor)) FROM shop.catalog_funnel_config $$;
CREATE FUNCTION shop.catalog_funnel_delete_account() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$ BEGIN
 DELETE FROM shop.catalog_funnel_views WHERE viewer_key=shop.catalog_funnel_key(OLD.id);
 RETURN OLD;
END $$;
CREATE TRIGGER catalog_funnel_delete_account BEFORE DELETE ON shop.local_users
 FOR EACH ROW EXECUTE FUNCTION shop.catalog_funnel_delete_account();
CREATE FUNCTION shop.record_funnel_product_open(p_actor uuid,p_product text) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE n timestamptz:=statement_timestamp(); d date:=(n AT TIME ZONE 'UTC')::date; k bytea;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=p_actor AND NOT u.blocked AND NOT u.is_founder
   AND u.role='customer') OR NOT shop.storefront_public_product(p_product) OR EXISTS
   (SELECT 1 FROM shop.product_details p JOIN shop.seller_stores s ON s.id=p.seller_id WHERE p.product_id=p_product AND s.owner_id=p_actor)
   OR EXISTS(SELECT 1 FROM shop.catalog_products p WHERE p.id=p_product AND (p.payload?'testBatch' OR lower(left(btrim(coalesce(p.payload->>'title','')),9))='[სატესტო]'))
 THEN RETURN; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('easyshop:funnel-view:'||p_actor::text,0));
 k:=shop.catalog_funnel_key(p_actor);
 IF (SELECT count(*) FROM shop.catalog_funnel_views v WHERE v.viewer_key=k AND v.day_utc=d)<150 THEN
  INSERT INTO shop.catalog_funnel_views(viewer_key,product_id,day_utc,viewed_at) VALUES(k,p_product,d,n)
  ON CONFLICT DO NOTHING;
 END IF;
 IF EXISTS(SELECT 1 FROM shop.catalog_funnel_config WHERE purged_at IS NULL OR purged_at<n-interval '4 hours')
   AND pg_try_advisory_xact_lock(hashtextextended('easyshop:funnel-retention',0)) THEN
  UPDATE shop.catalog_funnel_config SET purged_at=n WHERE purged_at IS NULL OR purged_at<n-interval '4 hours';
  IF FOUND THEN DELETE FROM shop.catalog_funnel_views WHERE day_utc<d-45; END IF;
 END IF;
END $$;
CREATE FUNCTION shop.capture_funnel_cart_add() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW.quantity<=OLD.quantity THEN RETURN NULL; END IF;
 UPDATE shop.catalog_funnel_views SET cart_at=statement_timestamp()
 WHERE viewer_key=shop.catalog_funnel_key(NEW.user_id) AND product_id=NEW.product_id AND cart_at IS NULL
 AND viewed_at<=statement_timestamp() AND day_utc>=(statement_timestamp() AT TIME ZONE 'UTC')::date-29;
 RETURN NULL;
 EXCEPTION WHEN OTHERS THEN RAISE WARNING 'EasyShop funnel cart metric skipped (%)', SQLSTATE; RETURN NULL;
END $$;
CREATE TRIGGER capture_funnel_cart_add AFTER INSERT OR UPDATE OF quantity ON shop.user_cart
 FOR EACH ROW EXECUTE FUNCTION shop.capture_funnel_cart_add();
CREATE INDEX purchase_chat_funnel_since ON shop.purchase_chat_threads(created_at);
CREATE FUNCTION shop.founder_purchase_funnel(p_actor uuid,p_days integer) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
BEGIN
 IF NOT shop.storefront_founder(p_actor) OR p_days IS NULL OR p_days NOT IN (7,14,30) THEN RETURN NULL; END IF;
 RETURN (WITH cohort AS MATERIALIZED (
  SELECT viewer_key,product_id,min(cart_at) AS cart_at
  FROM shop.catalog_funnel_views
  WHERE day_utc>=(statement_timestamp() AT TIME ZONE 'UTC')::date-(p_days-1)
  GROUP BY viewer_key,product_id
 ), eligible_chats AS MATERIALIZED (
  SELECT t.id,t.product_id,t.created_at,t.snapshot,shop.catalog_funnel_key(t.buyer_id) AS actor_key
  FROM shop.purchase_chat_threads t
  WHERE t.buyer_id<>t.seller_id AND t.created_at>=(((statement_timestamp() AT TIME ZONE 'UTC')::date-(p_days-1))::timestamp AT TIME ZONE 'UTC')
 ), stage AS (
  SELECT c.cart_at,p.chat,p.confirmed
  FROM cohort c LEFT JOIN LATERAL (
   SELECT count(*)>0 AS chat,count(*) FILTER(WHERE a.buyer_confirmed_at IS NOT NULL AND a.seller_confirmed_at IS NOT NULL)>0 AS confirmed
   FROM eligible_chats t LEFT JOIN shop.purchase_chat_proposals a ON a.thread_id=t.id AND a.buyer_confirmed_at>=t.created_at
   WHERE t.actor_key=c.viewer_key AND t.created_at>=c.cart_at
   AND (t.product_id=c.product_id OR
     EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(t.snapshot->'items')='array' THEN t.snapshot->'items' ELSE '[]'::jsonb END) i
       WHERE i->>'id'=c.product_id))
  ) p ON c.cart_at IS NOT NULL
 ) SELECT jsonb_build_object('days',p_days,'since',(SELECT started_at FROM shop.catalog_funnel_config),
  'through',statement_timestamp(),'open',count(*),'cart',count(*) FILTER(WHERE stage.cart_at IS NOT NULL),
  'chat',count(*) FILTER(WHERE stage.chat),'confirmed',count(*) FILTER(WHERE stage.confirmed))
 FROM stage);
END $$;
REVOKE ALL ON FUNCTION shop.catalog_funnel_key(uuid),shop.catalog_funnel_delete_account(),shop.record_funnel_product_open(uuid,text),shop.capture_funnel_cart_add(),shop.founder_purchase_funnel(uuid,integer) FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
GRANT EXECUTE ON FUNCTION shop.record_funnel_product_open(uuid,text) TO eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.founder_purchase_funnel(uuid,integer) TO eshop_owner_runtime;
COMMIT;
