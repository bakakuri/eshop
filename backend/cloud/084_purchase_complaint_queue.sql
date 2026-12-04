BEGIN;
CREATE TABLE shop.purchase_complaint_work (
 thread_id uuid PRIMARY KEY REFERENCES shop.purchase_order_complaints(thread_id) ON DELETE CASCADE,
 status text NOT NULL CHECK(status IN ('open','reviewing')), follow_up_on date, updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE shop.purchase_complaint_work ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.purchase_complaint_work FROM PUBLIC,eshop_public_app;
CREATE FUNCTION shop.purchase_complaint_queue(p_filter text,p_page integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE who uuid:=shop.purchase_chat_actor();
BEGIN
 IF NOT shop.purchase_chat_founder_active(who) THEN RETURN NULL; END IF;
 RETURN (WITH items AS (
 SELECT c.thread_id AS "threadId",left(t.snapshot->>'title',160) AS title,c.created_at AS "createdAt",
 CASE WHEN c.reviewed_at IS NOT NULL THEN 'resolved' ELSE coalesce(w.status,'open') END AS status,
 w.follow_up_on AS "followUpOn",coalesce(c.reviewed_at IS NULL AND w.follow_up_on<(clock_timestamp() AT TIME ZONE 'Asia/Tbilisi')::date,false) AS overdue
 FROM shop.purchase_order_complaints c JOIN shop.purchase_chat_threads t ON t.id=c.thread_id
 LEFT JOIN shop.purchase_complaint_work w ON w.thread_id=c.thread_id WHERE t.founder_id=who
 ), filtered AS (
 SELECT *,count(*) OVER () AS total FROM items WHERE p_filter='all' OR (p_filter='overdue' AND overdue) OR status=p_filter
 ORDER BY overdue DESC,"createdAt","threadId" LIMIT 21 OFFSET (p_page*20)
 ) SELECT coalesce(jsonb_agg(filtered),'[]'::jsonb) FROM filtered);
END $$;
CREATE FUNCTION shop.purchase_complaint_follow_up(p_thread uuid,p_status text,p_follow_up date) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE who uuid:=shop.purchase_chat_actor(); reviewed_at_value timestamptz;
BEGIN
 IF NOT shop.purchase_chat_founder_active(who) THEN RETURN 'forbidden'; END IF;
 SELECT c.reviewed_at INTO reviewed_at_value FROM shop.purchase_order_complaints c
 JOIN shop.purchase_chat_threads t ON t.id=c.thread_id WHERE t.id=p_thread AND t.founder_id=who FOR UPDATE OF t,c;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 IF reviewed_at_value IS NOT NULL THEN RETURN 'invalid_step'; END IF;
 IF p_status IS NULL OR p_status NOT IN ('open','reviewing') OR p_follow_up>(clock_timestamp() AT TIME ZONE 'Asia/Tbilisi')::date+366 THEN RETURN 'invalid'; END IF;
 INSERT INTO shop.purchase_complaint_work(thread_id,status,follow_up_on) VALUES(p_thread,p_status,p_follow_up)
 ON CONFLICT(thread_id) DO UPDATE SET status=EXCLUDED.status,follow_up_on=EXCLUDED.follow_up_on,updated_at=clock_timestamp();
 RETURN 'ok';
END $$;
REVOKE ALL ON FUNCTION shop.purchase_complaint_queue(text,integer),shop.purchase_complaint_follow_up(uuid,text,date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.purchase_complaint_queue(text,integer),shop.purchase_complaint_follow_up(uuid,text,date) TO eshop_public_app;
COMMIT;
