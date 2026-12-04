BEGIN;
CREATE FUNCTION shop.purchase_chat_offer_reward_terms(p_id uuid,p_revision uuid,p_quote jsonb,p_terms jsonb,p_code text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE outcome text; base jsonb; promo shop.business_reward_coupons%ROWTYPE; original numeric; rebate numeric;
BEGIN
 IF p_code IS NULL OR p_code!~'^[A-Z0-9][A-Z0-9_-]{2,31}$' THEN RETURN 'invalid'; END IF;
 outcome:=shop.purchase_chat_offer_terms(p_id,p_revision,p_quote,p_terms);
 IF outcome IS DISTINCT FROM 'ok' THEN RETURN outcome; END IF;
 SELECT x.quote INTO STRICT base FROM shop.purchase_chat_proposals x WHERE x.thread_id=p_id AND x.revision=p_revision AND x.buyer_confirmed_at IS NULL;
 SELECT * INTO promo FROM shop.business_reward_coupons c WHERE c.code=p_code AND c.enabled AND c.starts_at<=clock_timestamp() AND c.ends_at>clock_timestamp() FOR SHARE;
 original:=(base->>'subtotal')::numeric;
 IF promo.code IS NULL OR base->>'currency' IS DISTINCT FROM 'GEL' OR original IS NULL OR original*100<promo.min_minor THEN RAISE EXCEPTION 'purchase_coupon_unavailable' USING ERRCODE='23514'; END IF;
 rebate:=trunc(original*promo.percent)/100;
 IF rebate<=0 THEN RAISE EXCEPTION 'purchase_coupon_unavailable' USING ERRCODE='23514'; END IF;
 UPDATE shop.purchase_chat_proposals x SET quote=base||jsonb_build_object('couponCode',promo.code,'couponDiscount',rebate,'couponPercent',promo.percent,'total',(base->>'total')::numeric-rebate) WHERE x.thread_id=p_id AND x.revision=p_revision AND x.buyer_confirmed_at IS NULL;
 RETURN 'ok';
END $$;
REVOKE ALL ON FUNCTION shop.purchase_chat_offer_reward_terms(uuid,uuid,jsonb,jsonb,text) FROM PUBLIC,eshop_owner_runtime,eshop_app;
GRANT EXECUTE ON FUNCTION shop.purchase_chat_offer_reward_terms(uuid,uuid,jsonb,jsonb,text) TO eshop_public_app;
CREATE FUNCTION shop.purchase_chat_check_reward_confirmation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF OLD.buyer_confirmed_at IS NULL AND NEW.buyer_confirmed_at IS NOT NULL AND NEW.quote ? 'couponCode' THEN
  IF NOT EXISTS(SELECT 1 FROM shop.business_reward_coupons c WHERE c.code=NEW.quote->>'couponCode' AND c.enabled AND c.starts_at<=clock_timestamp() AND c.ends_at>clock_timestamp() FOR SHARE) THEN
   RAISE EXCEPTION 'purchase_coupon_unavailable' USING ERRCODE='23514';
  END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION shop.purchase_chat_check_reward_confirmation() FROM PUBLIC,eshop_public_app,eshop_owner_runtime,eshop_app;
CREATE TRIGGER reward_check_confirmation BEFORE UPDATE OF buyer_confirmed_at ON shop.purchase_chat_proposals FOR EACH ROW EXECUTE FUNCTION shop.purchase_chat_check_reward_confirmation();
CREATE FUNCTION shop.purchase_chat_lock_reward_quote() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE agreed jsonb;
BEGIN
 IF NEW.quote IS NULL THEN RETURN NEW; END IF;
 SELECT x.quote INTO agreed FROM shop.purchase_chat_proposals x WHERE x.thread_id=NEW.thread_id AND x.buyer_confirmed_at IS NOT NULL AND x.quote ? 'couponCode';
 IF agreed IS NULL THEN RETURN NEW; END IF;
 IF agreed->'currency' IS DISTINCT FROM NEW.quote->'currency' OR agreed->'subtotal' IS DISTINCT FROM NEW.quote->'subtotal' OR agreed->'shippingFee' IS DISTINCT FROM NEW.quote->'shippingFee' OR (agreed->>'total')::numeric IS DISTINCT FROM (NEW.quote->>'total')::numeric-(agreed->>'couponDiscount')::numeric THEN
  RAISE EXCEPTION 'purchase_coupon_unavailable' USING ERRCODE='23514';
 END IF;
 NEW.quote:=agreed;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION shop.purchase_chat_lock_reward_quote() FROM PUBLIC,eshop_public_app,eshop_owner_runtime,eshop_app;
CREATE TRIGGER reward_lock_quote BEFORE INSERT ON shop.purchase_chat_commerce FOR EACH ROW EXECUTE FUNCTION shop.purchase_chat_lock_reward_quote();
COMMIT;
