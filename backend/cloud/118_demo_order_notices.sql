BEGIN;

ALTER TABLE shop.demo_commerce_events ADD COLUMN notice_author_id uuid DEFAULT shop.storefront_actor();

CREATE TABLE shop.demo_order_notice_reads(
 actor_id uuid NOT NULL REFERENCES shop.local_users(id) ON DELETE CASCADE,
 event_id bigint NOT NULL REFERENCES shop.demo_commerce_events(seq) ON DELETE CASCADE,
 read_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(actor_id,event_id)
);
ALTER TABLE shop.demo_order_notice_reads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.demo_order_notice_reads FROM PUBLIC,eshop_public_app;
CREATE INDEX demo_order_notice_reads_event_idx ON shop.demo_order_notice_reads(event_id);
CREATE INDEX demo_order_notice_recent_event_idx ON shop.demo_commerce_events(at DESC,seq DESC)
 WHERE kind IN ('message','payment_paid','fulfillment_shipped','fulfillment_delivered','return_requested','return_approved','return_rejected','dispute_opened','dispute_resolved');

-- This function operates on the verified session actor, not a client-supplied UUID.
CREATE FUNCTION shop.demo_order_visible_notices(a uuid, f boolean, requested_event bigint DEFAULT NULL)
RETURNS TABLE(event_id bigint,order_id uuid,notice_role text,kind text,at timestamptz,is_read boolean)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$
 WITH visible AS (
  SELECT e.seq,e.order_id,e.kind,e.at,
   CASE
    WHEN e.kind='message' AND e.notice_author_id IS DISTINCT FROM a
     AND (e.notice_author_id IS NOT NULL OR NOT (
      (e.actor_role='buyer' AND o.buyer_id=a) OR (e.actor_role='seller' AND coalesce(s.owner_id=a,false)) OR (e.actor_role='admin' AND f)
     ))
     AND o.payment_status IN ('paid','partially_refunded','refunded')
      THEN CASE WHEN o.buyer_id=a THEN 'buyer' WHEN s.owner_id=a AND s.status='approved' THEN 'seller' WHEN f THEN 'admin' ELSE NULL END
    WHEN e.kind='payment_paid' AND s.owner_id=a AND s.status='approved'
      AND o.payment_status IN ('paid','partially_refunded','refunded') THEN 'seller'
    WHEN e.kind IN ('fulfillment_shipped','fulfillment_delivered','return_approved','return_rejected','dispute_resolved')
      AND o.buyer_id=a THEN 'buyer'
    WHEN e.kind IN ('return_requested','dispute_opened') AND f THEN 'admin'
    ELSE NULL END AS notice_role
  FROM shop.demo_commerce_events e
  JOIN shop.demo_commerce_orders o ON o.id=e.order_id
  LEFT JOIN shop.seller_stores s ON s.id=o.store_id
  WHERE e.kind IN ('message','payment_paid','fulfillment_shipped','fulfillment_delivered','return_requested','return_approved','return_rejected','dispute_opened','dispute_resolved')
    AND (o.buyer_id=a OR s.owner_id=a AND s.status='approved' OR f)
    AND (requested_event IS NULL OR e.seq=requested_event)
    AND e.at>=statement_timestamp()-interval '90 days'
 )
 SELECT v.seq,v.order_id,v.notice_role,v.kind,v.at,r.event_id IS NOT NULL
 FROM visible v LEFT JOIN shop.demo_order_notice_reads r ON r.event_id=v.seq AND r.actor_id=a WHERE v.notice_role IS NOT NULL;
$$;
REVOKE ALL ON FUNCTION shop.demo_order_visible_notices(uuid,boolean,bigint) FROM PUBLIC,eshop_public_app;

CREATE FUNCTION shop.demo_order_notices(p_action text,p_data jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE
 a uuid:=shop.storefront_actor();
 f boolean;
 event bigint;
 seen bigint;
 notices jsonb;
 unread integer;
 counts jsonb;
 work_queue jsonb;
BEGIN
 IF a IS NULL OR NOT EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=a AND NOT u.blocked) THEN
  RETURN jsonb_build_object('error','unauthorized');
 END IF;
 IF jsonb_typeof(coalesce(p_data,'{}'::jsonb)) IS DISTINCT FROM 'object' THEN
  RETURN jsonb_build_object('error','invalid');
 END IF;
 f:=shop.storefront_founder(a);
 IF p_action='read' THEN
  BEGIN event:=(p_data->>'eventId')::bigint; EXCEPTION WHEN data_exception THEN RETURN jsonb_build_object('error','invalid'); END;
  IF event IS NULL OR event<1 OR event>9007199254740991 THEN RETURN jsonb_build_object('error','invalid'); END IF;
  IF NOT EXISTS(SELECT 1 FROM shop.demo_order_visible_notices(a,f,event)) THEN
   RETURN jsonb_build_object('error','not_found');
  END IF;
  INSERT INTO shop.demo_order_notice_reads(actor_id,event_id) VALUES(a,event) ON CONFLICT DO NOTHING;
  RETURN jsonb_build_object('mode','demo','eventId',event,'read',true);
 END IF;
 IF p_action='read_all' THEN
  BEGIN event:=(p_data->>'seenThrough')::bigint; EXCEPTION WHEN data_exception THEN RETURN jsonb_build_object('error','invalid'); END;
  IF event IS NULL OR event<1 OR event>9007199254740991 THEN RETURN jsonb_build_object('error','invalid'); END IF;
  IF NOT EXISTS(SELECT 1 FROM shop.demo_order_visible_notices(a,f,event)) THEN
   RETURN jsonb_build_object('error','not_found');
  END IF;
  INSERT INTO shop.demo_order_notice_reads(actor_id,event_id)
   SELECT a,v.event_id FROM shop.demo_order_visible_notices(a,f) v WHERE v.event_id<=event AND NOT v.is_read
   ON CONFLICT DO NOTHING;
  RETURN jsonb_build_object('mode','demo','seenThrough',event,'read',true);
 END IF;
 IF p_action IN ('notices','summary') THEN
  WITH visible AS MATERIALIZED(SELECT * FROM shop.demo_order_visible_notices(a,f)),
   recent AS (SELECT * FROM visible ORDER BY at DESC,event_id DESC LIMIT 60)
  SELECT (SELECT count(*)::int FROM visible WHERE kind='message' AND NOT is_read),
   CASE WHEN p_action='summary' THEN '[]'::jsonb ELSE
    (SELECT coalesce(jsonb_agg(jsonb_build_object('eventId',event_id,'orderId',order_id,'role',notice_role,'kind',kind,'at',at,'read',is_read)
     ORDER BY at DESC,event_id DESC),'[]'::jsonb) FROM recent) END
   ,(SELECT max(event_id) FROM visible)
  INTO unread,notices,seen;
  RETURN jsonb_build_object('mode','demo','notices',notices,'unreadReplies',unread,'seenThrough',seen);
 END IF;
 IF p_action='queue' THEN
  IF NOT f THEN RETURN jsonb_build_object('error','forbidden'); END IF;
  WITH pending AS MATERIALIZED(
   SELECT d.order_id,'dispute'::text kind,d.created_at at FROM shop.demo_commerce_disputes d WHERE d.status='open'
   UNION ALL
   SELECT r.order_id,'return',r.created_at FROM shop.demo_commerce_returns r WHERE r.status='pending'
   UNION ALL
   SELECT o.id,'payment',o.created_at FROM shop.demo_commerce_orders o
    WHERE o.payment_status='processing' AND o.held_until>statement_timestamp()
   UNION ALL
   SELECT o.id,'shipping',p.paid_at+make_interval(days=>CASE WHEN o.quote->>'maxDays' IN ('1','2','3','4','5','6','7','8','9','10') THEN
      (o.quote->>'maxDays')::integer+2 WHEN o.quote->>'delivery'='pickup' THEN 3 ELSE 5 END)
    FROM shop.demo_commerce_orders o
    CROSS JOIN LATERAL(SELECT min(e.at) AS paid_at FROM shop.demo_commerce_events e WHERE e.order_id=o.id AND e.kind='payment_paid') p
    WHERE o.payment_status IN ('paid','partially_refunded') AND o.fulfillment_status IN ('unfulfilled','preparing')
     AND p.paid_at+make_interval(days=>CASE WHEN o.quote->>'maxDays' IN ('1','2','3','4','5','6','7','8','9','10') THEN
      (o.quote->>'maxDays')::integer+2 WHEN o.quote->>'delivery'='pickup' THEN 3 ELSE 5 END)<=statement_timestamp()
  ), recent AS (SELECT * FROM (SELECT p.*,row_number() OVER(PARTITION BY kind ORDER BY at ASC,order_id) AS n FROM pending p) x WHERE n<=40)
  SELECT (SELECT coalesce(jsonb_agg(jsonb_build_object('orderId',order_id,'kind',kind,'at',at) ORDER BY at ASC,order_id,kind),'[]'::jsonb) FROM recent),
   (SELECT coalesce(jsonb_object_agg(kind,n),'{}'::jsonb) FROM (SELECT kind,count(*) AS n FROM pending GROUP BY kind) c)
  INTO work_queue,counts;
  RETURN jsonb_build_object('mode','demo','queue',work_queue,'counts',counts);
 END IF;
 RETURN jsonb_build_object('error','invalid');
END;
$$;
REVOKE ALL ON FUNCTION shop.demo_order_notices(text,jsonb) FROM PUBLIC,eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.demo_order_notices(text,jsonb) TO eshop_public_app;
COMMIT;
