BEGIN;
CREATE FUNCTION shop.purchase_chat_store_credit_eligible(t shop.purchase_chat_threads) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT t.buyer_id<>t.seller_id AND NOT EXISTS (
   SELECT 1
   FROM jsonb_array_elements(CASE WHEN jsonb_typeof(t.snapshot->'items')='array'
    THEN t.snapshot->'items' ELSE jsonb_build_array(t.snapshot) END) AS x(item)
   LEFT JOIN shop.catalog_products p ON p.id=x.item->>'id'
   LEFT JOIN shop.product_details d ON d.product_id=p.id
   WHERE p.id IS NULL OR d.seller_id IS DISTINCT FROM t.store_id OR d.is_demo IS DISTINCT FROM false
    OR p.payload->'demo' = 'true'::jsonb OR p.payload ? 'testBatch'
    OR lower(btrim(coalesce(x.item->>'title',''))) LIKE '[სატესტო]%'
    OR lower(btrim(coalesce(p.payload->>'title',p.payload->>'name',''))) LIKE '[სატესტო]%'
 );
$$;
REVOKE ALL ON FUNCTION shop.purchase_chat_store_credit_eligible(shop.purchase_chat_threads) FROM PUBLIC,eshop_public_app,eshop_owner_runtime,eshop_app;

CREATE FUNCTION shop.purchase_chat_offer_store_credit(p_id uuid,p_revision uuid,p_quote jsonb,p_terms jsonb,p_minor bigint) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE outcome text; base jsonb; t shop.purchase_chat_threads%ROWTYPE; rebate numeric;
BEGIN
 IF p_minor IS NULL OR p_minor NOT BETWEEN 1 AND 100000000 THEN RETURN 'invalid'; END IF;
 outcome:=shop.purchase_chat_offer_terms(p_id,p_revision,p_quote,p_terms);
 IF outcome IS DISTINCT FROM 'ok' THEN RETURN outcome; END IF;
 SELECT * INTO STRICT t FROM shop.purchase_chat_threads WHERE id=p_id;
 SELECT x.quote INTO STRICT base FROM shop.purchase_chat_proposals x
  WHERE x.thread_id=p_id AND x.revision=p_revision AND x.buyer_confirmed_at IS NULL;
 rebate:=p_minor::numeric/100;
 IF base->>'currency' IS DISTINCT FROM 'GEL' OR rebate>(base->>'subtotal')::numeric OR
  NOT shop.purchase_chat_store_credit_eligible(t) OR p_minor>coalesce(shop.store_reward_credit_balance(t.store_id,t.buyer_id),0) THEN
  RAISE EXCEPTION 'purchase_store_credit_unavailable' USING ERRCODE='23514';
 END IF;
 UPDATE shop.purchase_chat_proposals x SET quote=base||jsonb_build_object(
   'storeCreditDiscount',rebate,'storeCreditMinor',p_minor,'total',(base->>'total')::numeric-rebate)
  WHERE x.thread_id=p_id AND x.revision=p_revision AND x.buyer_confirmed_at IS NULL;
 RETURN 'ok';
END $$;
REVOKE ALL ON FUNCTION shop.purchase_chat_offer_store_credit(uuid,uuid,jsonb,jsonb,bigint) FROM PUBLIC,eshop_owner_runtime,eshop_app;
GRANT EXECUTE ON FUNCTION shop.purchase_chat_offer_store_credit(uuid,uuid,jsonb,jsonb,bigint) TO eshop_public_app;

CREATE FUNCTION shop.purchase_chat_debit_store_credit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t shop.purchase_chat_threads%ROWTYPE; spend bigint;
BEGIN
 IF OLD.buyer_confirmed_at IS NOT NULL OR NEW.buyer_confirmed_at IS NULL OR NOT (NEW.quote ? 'storeCreditMinor') THEN RETURN NEW; END IF;
 SELECT * INTO STRICT t FROM shop.purchase_chat_threads WHERE id=NEW.thread_id;
 spend:=(NEW.quote->>'storeCreditMinor')::bigint;
 IF shop.purchase_chat_actor() IS DISTINCT FROM t.buyer_id OR
   NEW.quote->>'currency' IS DISTINCT FROM 'GEL' OR spend NOT BETWEEN 1 AND 100000000 OR
   spend::numeric/100>(NEW.quote->>'subtotal')::numeric OR NEW.quote ? 'couponCode' OR
   (NEW.quote->>'storeCreditDiscount')::numeric IS DISTINCT FROM spend::numeric/100 OR
   NOT shop.purchase_chat_store_credit_eligible(t) THEN
  RAISE EXCEPTION 'purchase_store_credit_unavailable' USING ERRCODE='23514';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(t.store_id::text||':'||t.buyer_id::text,0));
 IF spend>coalesce(shop.store_reward_credit_balance(t.store_id,t.buyer_id),0) THEN
  RAISE EXCEPTION 'purchase_store_credit_unavailable' USING ERRCODE='23514';
 END IF;
 INSERT INTO shop.store_reward_ledger(store_id,buyer_id,kind,amount_minor,thread_id,actor_id,reason)
 VALUES(t.store_id,t.buyer_id,'credit_redeem',-spend,t.id,t.buyer_id,'Buyer confirmed store credit on immutable order quote');
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION shop.purchase_chat_debit_store_credit() FROM PUBLIC,eshop_public_app,eshop_owner_runtime,eshop_app;
CREATE TRIGGER store_credit_check_confirmation BEFORE UPDATE OF buyer_confirmed_at ON shop.purchase_chat_proposals
FOR EACH ROW EXECUTE FUNCTION shop.purchase_chat_debit_store_credit();

CREATE FUNCTION shop.purchase_chat_lock_store_credit_quote() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE agreed jsonb;
BEGIN
 IF NEW.quote IS NULL THEN RETURN NEW; END IF;
 SELECT x.quote INTO agreed FROM shop.purchase_chat_proposals x
  WHERE x.thread_id=NEW.thread_id AND x.buyer_confirmed_at IS NOT NULL AND x.quote ? 'storeCreditMinor';
 IF agreed IS NULL THEN RETURN NEW; END IF;
 IF agreed->'currency' IS DISTINCT FROM NEW.quote->'currency' OR agreed->'subtotal' IS DISTINCT FROM NEW.quote->'subtotal'
  OR agreed->'shippingFee' IS DISTINCT FROM NEW.quote->'shippingFee'
  OR (agreed->>'total')::numeric IS DISTINCT FROM (NEW.quote->>'total')::numeric-(agreed->>'storeCreditDiscount')::numeric THEN
  RAISE EXCEPTION 'purchase_store_credit_unavailable' USING ERRCODE='23514';
 END IF;
 NEW.quote:=agreed;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION shop.purchase_chat_lock_store_credit_quote() FROM PUBLIC,eshop_public_app,eshop_owner_runtime,eshop_app;
CREATE TRIGGER store_credit_lock_quote BEFORE INSERT ON shop.purchase_chat_commerce
FOR EACH ROW EXECUTE FUNCTION shop.purchase_chat_lock_store_credit_quote();

CREATE FUNCTION shop.purchase_chat_restore_cancelled_store_credit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE spent shop.store_reward_ledger%ROWTYPE;
BEGIN
 IF NEW.cancellation->>'status' IS DISTINCT FROM 'approved' THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND OLD.cancellation->>'status'='approved' THEN RETURN NEW; END IF;
 SELECT * INTO spent FROM shop.store_reward_ledger WHERE thread_id=NEW.thread_id AND kind='credit_redeem';
 IF NOT FOUND THEN RETURN NEW; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(spent.store_id::text||':'||spent.buyer_id::text,0));
 INSERT INTO shop.store_reward_ledger(store_id,buyer_id,kind,amount_minor,thread_id,actor_id,reason)
 VALUES(spent.store_id,spent.buyer_id,'credit_restore',-spent.amount_minor,spent.thread_id,shop.purchase_chat_actor(),'Approved cancellation restored non-cash store credit')
 ON CONFLICT DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION shop.purchase_chat_restore_cancelled_store_credit() FROM PUBLIC,eshop_public_app,eshop_owner_runtime,eshop_app;
CREATE TRIGGER store_credit_restore_cancelled AFTER INSERT OR UPDATE OF cancellation ON shop.purchase_chat_commerce
FOR EACH ROW EXECUTE FUNCTION shop.purchase_chat_restore_cancelled_store_credit();
COMMIT;
