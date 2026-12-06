BEGIN;

-- Keep the existing approved-store and privacy-thresholded message/delivery
-- calculations, but do not infer real sales from legacy chats or simulations.
ALTER FUNCTION shop.storefront_seller_trust(text) RENAME TO storefront_seller_trust_base;
REVOKE ALL ON FUNCTION shop.storefront_seller_trust_base(text) FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
CREATE INDEX IF NOT EXISTS seller_trust_order_store_status ON shop.demo_commerce_orders(store_id,created_at DESC,id)
 WHERE payment_status IN ('paid','partially_refunded');

CREATE FUNCTION shop.storefront_seller_trust(p_product text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE base jsonb; sale_count bigint; buyers_count bigint; receipt_count bigint; receipt_buyers bigint;
BEGIN
 base:=shop.storefront_seller_trust_base(p_product);
 IF base IS NULL THEN RETURN NULL; END IF;
 -- The public storefront may have no Stripe settlement schema at all.
 -- Keep the approved legacy trust view available until that schema is installed.
 IF to_regclass('shop.stripe_order_items') IS NULL OR to_regclass('shop.stripe_order_attempts') IS NULL THEN
  RETURN base;
 END IF;
 WITH eligible AS MATERIALIZED (
  SELECT o.id,o.buyer_id,EXISTS(
    SELECT 1 FROM shop.demo_commerce_events e WHERE e.order_id=o.id AND e.kind='receipt_confirmed' AND e.actor_role='buyer'
  ) AND o.fulfillment_status='delivered' AS received
  FROM shop.product_details d JOIN shop.seller_stores s ON s.id=d.seller_id
   JOIN shop.demo_commerce_orders o ON o.store_id=s.id AND o.buyer_id<>s.owner_id
   JOIN shop.stripe_order_items m ON m.order_id=o.id
   JOIN shop.stripe_order_attempts a ON a.checkout_id=m.checkout_id AND a.buyer_id=o.buyer_id
  WHERE d.product_id=p_product AND a.provider_mode='live' AND a.status='paid'
   AND a.session_id IS NOT NULL AND a.payment_intent_id IS NOT NULL
   AND o.payment_status IN ('paid','partially_refunded')
   AND o.created_at>=statement_timestamp()-interval '90 days'
   AND EXISTS(SELECT 1 FROM shop.demo_commerce_ledger l WHERE l.order_id=o.id AND l.kind='capture'
    AND l.source='stripe_checkout' AND l.delta>o.refunded_minor)
   AND NOT EXISTS(SELECT 1 FROM shop.demo_commerce_disputes f WHERE f.order_id=o.id AND f.status='open')
 )
 SELECT count(*),count(DISTINCT buyer_id),count(*) FILTER(WHERE received),count(DISTINCT buyer_id) FILTER(WHERE received)
 INTO sale_count,buyers_count,receipt_count,receipt_buyers FROM eligible;
 IF buyers_count>=5 THEN base:=base||jsonb_build_object('completedOrders',sale_count); END IF;
 IF receipt_buyers>=5 THEN base:=base||jsonb_build_object('liveBuyerConfirmedDeliveries',receipt_count); END IF;
 RETURN base;
END;
$$;
REVOKE ALL ON FUNCTION shop.storefront_seller_trust(text) FROM PUBLIC,eshop_owner_runtime;
GRANT EXECUTE ON FUNCTION shop.storefront_seller_trust(text) TO eshop_public_app;
COMMIT;
