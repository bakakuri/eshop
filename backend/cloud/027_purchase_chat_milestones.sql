-- Additive, hosted order tracking for private purchase discussions.
-- The recorded payment is a manual acknowledgement: no transaction, inventory,
-- payment operation or legacy order row is created.
ALTER TABLE shop.purchase_chat_threads
 ADD COLUMN IF NOT EXISTS milestone text NOT NULL DEFAULT 'requested'
  CHECK (milestone IN ('requested','awaiting_payment','paid','preparing','shipped','delivered')),
 ADD COLUMN IF NOT EXISTS milestone_at timestamptz;
ALTER TABLE shop.purchase_chat_messages
 ADD COLUMN IF NOT EXISTS milestone text
  CHECK (milestone IN ('awaiting_payment','paid','preparing','shipped','delivered'));
CREATE UNIQUE INDEX IF NOT EXISTS purchase_chat_milestone_once
 ON shop.purchase_chat_messages(thread_id,milestone) WHERE milestone IS NOT NULL;
CREATE INDEX IF NOT EXISTS purchase_chat_buyer_delivered
 ON shop.purchase_chat_threads(buyer_id,milestone_at DESC,id) WHERE milestone='delivered';

CREATE OR REPLACE FUNCTION shop.apply_purchase_chat_milestone(p_id uuid,p_status text)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE
 t shop.purchase_chat_threads%ROWTYPE;
 actor uuid := shop.purchase_chat_actor();
 steps text[] := ARRAY['requested','awaiting_payment','paid','preparing','shipped','delivered'];
 current_pos int;
 target_pos int;
 stamp timestamptz;
 message text;
BEGIN
 IF actor IS NULL THEN RETURN 'not_found'; END IF;
 SELECT * INTO t FROM shop.purchase_chat_threads x
 WHERE x.id=p_id AND shop.purchase_chat_visible(x.buyer_id,x.seller_id,x.founder_id,x.store_id)
 FOR UPDATE;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 target_pos:=array_position(steps,p_status);
 IF target_pos IS NULL OR target_pos=1 THEN RETURN 'invalid'; END IF;
 IF p_status='delivered' THEN
  IF actor<>t.buyer_id THEN RETURN 'forbidden'; END IF;
 ELSE
  IF actor=t.buyer_id OR NOT (
   (actor=t.seller_id AND shop.purchase_chat_store_active(t.store_id,t.seller_id))
   OR (actor=t.founder_id AND shop.purchase_chat_founder_active(t.founder_id))
  ) THEN RETURN 'forbidden'; END IF;
 END IF;
 current_pos:=array_position(steps,t.milestone);
 IF target_pos<=current_pos THEN RETURN 'ok'; END IF;
 IF EXISTS(SELECT 1 FROM shop.purchase_chat_closures x WHERE x.thread_id=t.id) THEN RETURN 'closed'; END IF;
 IF target_pos<>current_pos+1 THEN RETURN 'invalid_step'; END IF;
 stamp:=clock_timestamp();
 message:=CASE p_status
  WHEN 'awaiting_payment' THEN 'შეკვეთის მოთხოვნა მიღებულია. ველოდებით გადახდას.'
  WHEN 'paid' THEN 'პლატფორმის გარეთ მიღებული გადახდა ხელით დადასტურდა. საიტიდან თანხა არ ჩამოჭრილა.'
  WHEN 'preparing' THEN 'შეკვეთის მომზადება დაიწყო.'
  WHEN 'shipped' THEN 'შეკვეთა გაიგზავნა.'
  WHEN 'delivered' THEN 'მყიდველმა დაადასტურა შეკვეთის მიღება.' END;
 INSERT INTO shop.purchase_chat_messages(thread_id,sender_id,body,created_at,milestone)
 VALUES(t.id,actor,message,stamp,p_status);
 UPDATE shop.purchase_chat_threads SET milestone=p_status,milestone_at=stamp,updated_at=greatest(updated_at,stamp)
 WHERE id=t.id;
 RETURN 'ok';
END
$$;
REVOKE ALL ON FUNCTION shop.apply_purchase_chat_milestone(uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.apply_purchase_chat_milestone(uuid,text) TO eshop_public_app;
DROP POLICY IF EXISTS purchase_chat_closure_founder ON shop.purchase_chat_closures;
CREATE POLICY purchase_chat_closure_founder ON shop.purchase_chat_closures FOR INSERT TO eshop_public_app
 WITH CHECK (founder_id=shop.purchase_chat_actor() AND shop.purchase_chat_founder_active(founder_id)
   AND EXISTS (SELECT 1 FROM shop.purchase_chat_threads t
    WHERE t.id=purchase_chat_closures.thread_id AND t.founder_id=purchase_chat_closures.founder_id
      AND t.milestone IN ('requested','delivered')));
