BEGIN;
CREATE TABLE shop.store_reward_ledger (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 store_id uuid NOT NULL REFERENCES shop.seller_stores(id),
 buyer_id uuid NOT NULL REFERENCES shop.local_users(id),
 kind text NOT NULL CHECK(kind IN ('credit_grant','credit_redeem','credit_restore')),
 amount_minor bigint NOT NULL CHECK(
   (kind='credit_grant' AND amount_minor BETWEEN 1 AND 1000000)
   OR (kind='credit_restore' AND amount_minor>0)
   OR (kind='credit_redeem' AND amount_minor<0)),
 thread_id uuid,
 actor_id uuid REFERENCES shop.local_users(id),
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 180),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(thread_id,kind),
 CHECK((kind='credit_grant' AND thread_id IS NULL AND actor_id IS NOT NULL)
   OR (kind<>'credit_grant' AND thread_id IS NOT NULL))
);
CREATE INDEX store_reward_ledger_balance ON shop.store_reward_ledger(store_id,buyer_id);
CREATE INDEX store_reward_ledger_buyer ON shop.store_reward_ledger(buyer_id,store_id);
CREATE TABLE shop.store_reward_campaigns (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 store_id uuid NOT NULL REFERENCES shop.seller_stores(id),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 100),
 description text NOT NULL CHECK(length(btrim(description)) BETWEEN 1 AND 400),
 enabled boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 created_by uuid NOT NULL REFERENCES shop.local_users(id)
);
CREATE INDEX store_reward_campaigns_store ON shop.store_reward_campaigns(store_id,created_at DESC);
CREATE TABLE shop.store_reward_campaign_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 campaign_id uuid NOT NULL REFERENCES shop.store_reward_campaigns(id),
 actor_id uuid NOT NULL REFERENCES shop.local_users(id),
 action text NOT NULL CHECK(action IN ('created','enabled','disabled')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE shop.store_reward_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.store_reward_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.store_reward_campaign_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.store_reward_ledger,shop.store_reward_campaigns,shop.store_reward_campaign_events FROM PUBLIC,eshop_public_app,eshop_owner_runtime,eshop_app;

CREATE FUNCTION shop.store_reward_credit_balance(p_store uuid,p_buyer uuid) RETURNS bigint
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$ SELECT coalesce(sum(amount_minor),0)::bigint FROM shop.store_reward_ledger WHERE store_id=p_store AND buyer_id=p_buyer $$;

-- Read current earning from authoritative order facts. Returns cannot leave stale earned points.
-- Award one point per GEL of net merchandise (1 point = 1 tetri-equivalent); floor per order.
-- Allocate fixed discounts pro rata across
-- retained merchandise, so a return never increases earning. Delivery is not merchandise.
CREATE FUNCTION shop.store_reward_points(p_buyer uuid) RETURNS TABLE(store_id uuid,points_minor bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT t.store_id,sum(div(greatest(0,sub.total-ret.value)
  * greatest(0,sub.total-sub.discount), nullif(sub.total,0)))::bigint
 FROM shop.purchase_chat_threads t
 JOIN shop.purchase_chat_commerce c ON c.thread_id=t.id
 JOIN shop.purchase_chat_proposals p ON p.thread_id=t.id AND p.buyer_confirmed_at IS NOT NULL
 LEFT JOIN shop.catalog_products cp ON cp.id=t.product_id
 LEFT JOIN shop.product_details pd ON pd.product_id=cp.id
 CROSS JOIN LATERAL (
   SELECT (c.quote->>'subtotal')::numeric AS total,
    coalesce((c.quote->>'couponDiscount')::numeric,0)+coalesce((c.quote->>'storeCreditDiscount')::numeric,0) AS discount
 ) sub
 CROSS JOIN LATERAL (
  SELECT coalesce(sum((line->>'price')::numeric * least(r.qty,(line->>'quantity')::bigint)),0) AS value
  FROM jsonb_array_elements(p.items) WITH ORDINALITY AS lines(line,n)
  JOIN LATERAL (SELECT sum(quantity) AS qty FROM shop.purchase_chat_line_returns
     WHERE thread_id=t.id AND line_no=n-1 AND status='approved' HAVING count(*)>0) r ON true
 ) ret
 WHERE t.buyer_id=p_buyer AND t.buyer_id<>t.seller_id
   AND t.milestone='delivered' AND t.store_id IS NOT NULL
   AND c.quote->>'currency'='GEL' AND sub.total>0
   AND EXISTS(SELECT 1 FROM shop.purchase_chat_messages m WHERE m.thread_id=t.id AND m.milestone='delivered' AND m.sender_id=t.buyer_id)
   AND coalesce(c.cancellation->>'status','')<>'approved' AND coalesce(c.return_request->>'status','')<>'approved'
   AND NOT coalesce(cp.payload?'testBatch',false) AND NOT coalesce(pd.is_demo,false)
   AND cp.payload->'demo' IS DISTINCT FROM 'true'::jsonb
   AND strpos(lower(btrim(coalesce(t.snapshot->>'title',''))),'[სატესტო]')<>1
   AND NOT EXISTS (
     SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(t.snapshot->'items')='array'
       THEN t.snapshot->'items' ELSE '[]'::jsonb END) i
     LEFT JOIN shop.catalog_products ip ON ip.id=i->>'id'
     LEFT JOIN shop.product_details ipd ON ipd.product_id=ip.id
     WHERE coalesce(ip.payload?'testBatch',false) OR coalesce(ipd.is_demo,false)
        OR ip.payload->'demo'='true'::jsonb OR strpos(lower(btrim(coalesce(i->>'title',''))),'[სატესტო]')=1
   )
 GROUP BY t.store_id
$$;

CREATE FUNCTION shop.store_reward_balance(p_store uuid,p_buyer uuid) RETURNS TABLE(points_minor bigint,credit_minor bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$ SELECT coalesce((SELECT r.points_minor FROM shop.store_reward_points(p_buyer) r WHERE r.store_id=p_store),0),
 shop.store_reward_credit_balance(p_store,p_buyer) $$;

CREATE FUNCTION shop.store_rewards(p_action text,p jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_actor(); s uuid; b uuid; c uuid; request uuid;
 amount bigint; enabled_value boolean; ledger shop.store_reward_ledger%ROWTYPE; store_choices jsonb;
BEGIN
 IF NOT EXISTS(SELECT FROM shop.local_users u WHERE u.id=a AND NOT u.blocked) THEN
  RETURN jsonb_build_object('error','unauthorized');
 END IF;
 IF p_action='summary' THEN
  RETURN (WITH points AS MATERIALIZED(SELECT * FROM shop.store_reward_points(a)),
    credits AS MATERIALIZED(SELECT l.store_id,sum(l.amount_minor) AS credit FROM shop.store_reward_ledger l WHERE buyer_id=a GROUP BY l.store_id),
    relevant AS (
     SELECT store_id FROM points UNION SELECT store_id FROM credits
     UNION SELECT store_id FROM shop.store_reward_campaigns WHERE enabled
    )
    SELECT jsonb_build_object('currency','GEL','stores',coalesce(jsonb_agg(to_jsonb(row_data)),'[]'::jsonb))
    FROM (SELECT st.id "storeId",st.name "storeName",coalesce(pt.points_minor,0) "pointsMinor",
      coalesce(cr.credit,0) "creditMinor",
      (SELECT coalesce(jsonb_agg(to_jsonb(k)),'[]'::jsonb) FROM
        (SELECT id,title,description,enabled FROM shop.store_reward_campaigns
          WHERE store_id=st.id AND enabled AND st.status='approved' ORDER BY created_at DESC,id LIMIT 30) k) campaigns
     FROM relevant r JOIN shop.seller_stores st ON st.id=r.store_id
     LEFT JOIN points pt ON pt.store_id=st.id LEFT JOIN credits cr ON cr.store_id=st.id
     WHERE st.status='approved' OR pt.points_minor>0 OR cr.credit>0
     ORDER BY st.name,st.id LIMIT 200) row_data);
 END IF;

 IF p_action NOT IN ('manage','credit_grant','campaign_create','campaign_set_enabled') THEN
  RETURN jsonb_build_object('error','invalid');
 END IF;
 IF coalesce(p->>'storeId','')<>'' THEN s:=(p->>'storeId')::uuid; END IF;
 IF p_action='manage' THEN
  SELECT coalesce(jsonb_agg(jsonb_build_object('storeId',st.id,'storeName',st.name) ORDER BY st.name,st.id),'[]'::jsonb)
  INTO store_choices FROM shop.seller_stores st WHERE st.owner_id=a AND st.status='approved';
  IF s IS NULL THEN s:=(store_choices->0->>'storeId')::uuid; END IF;
  IF s IS NULL THEN RETURN jsonb_build_object('stores',store_choices,'storeId',NULL,'campaigns','[]'::jsonb,'activity','[]'::jsonb); END IF;
 END IF;
 -- The shop owner is the existing store-admin role. Founder/admin is not a cross-store override.
 IF NOT EXISTS(SELECT FROM shop.seller_stores st WHERE st.id=s AND st.owner_id=a AND st.status='approved') THEN
  RETURN jsonb_build_object('error','forbidden');
 END IF;
 IF p_action='manage' THEN
  RETURN jsonb_build_object('stores',store_choices,'storeId',s,
   'campaigns',(SELECT coalesce(jsonb_agg(to_jsonb(k)),'[]'::jsonb) FROM
     (SELECT id,title,description,enabled,created_at AS "createdAt" FROM shop.store_reward_campaigns
       WHERE store_id=s ORDER BY created_at DESC,id LIMIT 100) k),
   'activity',(SELECT coalesce(jsonb_agg(to_jsonb(k)),'[]'::jsonb) FROM
     (SELECT id,buyer_id AS "buyerId",kind,amount_minor AS "amountMinor",reason,created_at AS "createdAt"
       FROM shop.store_reward_ledger WHERE store_id=s ORDER BY created_at DESC,id LIMIT 100) k));
 ELSIF p_action='credit_grant' THEN
  SELECT u.id INTO b FROM shop.local_users u
   WHERE NOT u.blocked AND u.id<>a AND (u.id=(p->>'buyerId')::uuid OR u.email=p->>'buyerEmail')
    AND EXISTS(SELECT FROM shop.purchase_chat_threads t WHERE t.buyer_id=u.id AND t.store_id=s);
  IF NOT FOUND THEN RETURN jsonb_build_object('error','account_not_found'); END IF;
  amount:=(p->>'amountMinor')::bigint;
  request:=(p->>'requestId')::uuid;
  PERFORM pg_advisory_xact_lock(hashtextextended(s::text||':'||b::text,0));
  INSERT INTO shop.store_reward_ledger(id,store_id,buyer_id,actor_id,kind,amount_minor,reason)
   VALUES(request,s,b,a,'credit_grant',amount,p->>'reason') ON CONFLICT(id) DO NOTHING;
  IF NOT FOUND THEN
   SELECT * INTO ledger FROM shop.store_reward_ledger WHERE id=request AND store_id=s;
   IF NOT FOUND OR ledger.buyer_id IS DISTINCT FROM b OR ledger.actor_id IS DISTINCT FROM a
     OR ledger.kind<>'credit_grant' OR ledger.amount_minor IS DISTINCT FROM amount
     OR ledger.reason IS DISTINCT FROM p->>'reason' THEN RETURN jsonb_build_object('error','duplicate'); END IF;
  END IF;
  RETURN jsonb_build_object('ok',true);
 ELSIF p_action='campaign_create' THEN
  INSERT INTO shop.store_reward_campaigns(store_id,title,description,created_by)
   VALUES(s,p->>'title',p->>'description',a) RETURNING id INTO c;
  INSERT INTO shop.store_reward_campaign_events(campaign_id,actor_id,action) VALUES(c,a,'created');
 ELSE
  c:=(p->>'campaignId')::uuid; enabled_value:=(p->>'enabled')::boolean;
  PERFORM 1 FROM shop.store_reward_campaigns WHERE id=c AND store_id=s FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','unavailable'); END IF;
  UPDATE shop.store_reward_campaigns SET enabled=enabled_value WHERE id=c AND store_id=s AND enabled IS DISTINCT FROM enabled_value;
  IF FOUND THEN
   INSERT INTO shop.store_reward_campaign_events(campaign_id,actor_id,action)
    VALUES(c,a,CASE WHEN enabled_value THEN 'enabled' ELSE 'disabled' END);
  END IF;
 END IF;
 RETURN jsonb_build_object('ok',true,'campaignId',c);
EXCEPTION WHEN invalid_text_representation OR check_violation OR not_null_violation OR numeric_value_out_of_range THEN
 RETURN jsonb_build_object('error','invalid');
END;
$$;
REVOKE ALL ON FUNCTION shop.store_reward_points(uuid),shop.store_reward_credit_balance(uuid,uuid),
 shop.store_reward_balance(uuid,uuid),shop.store_rewards(text,jsonb) FROM PUBLIC,eshop_public_app,eshop_owner_runtime,eshop_app;
GRANT EXECUTE ON FUNCTION shop.store_rewards(text,jsonb) TO eshop_public_app;
COMMIT;
