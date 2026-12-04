-- Deliberately isolated from real orders, payment providers and finance.
BEGIN;
CREATE TABLE IF NOT EXISTS shop.demo_payment_scenarios (
 actor_id uuid NOT NULL REFERENCES shop.local_users(id) ON DELETE CASCADE,
 id uuid NOT NULL,
 amount_minor integer NOT NULL CHECK (amount_minor BETWEEN 1 AND 10000000),
 outcome text NOT NULL CHECK (outcome IN ('approve','decline')),
 state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','paid','declined','refunded')),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 PRIMARY KEY(actor_id,id)
);
CREATE INDEX IF NOT EXISTS demo_payment_scenarios_history
 ON shop.demo_payment_scenarios(actor_id,created_at DESC,id);
CREATE TABLE IF NOT EXISTS shop.demo_payment_events (
 actor_id uuid NOT NULL,
 scenario_id uuid NOT NULL,
 kind text NOT NULL CHECK (kind IN ('created','paid','declined','refunded')),
 amount_minor integer NOT NULL CHECK (amount_minor BETWEEN 1 AND 10000000),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(actor_id,scenario_id,kind),
 FOREIGN KEY(actor_id,scenario_id) REFERENCES shop.demo_payment_scenarios(actor_id,id) ON DELETE CASCADE
);
ALTER TABLE shop.demo_payment_scenarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.demo_payment_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.demo_payment_scenarios,shop.demo_payment_events FROM PUBLIC,eshop_public_app;
CREATE OR REPLACE FUNCTION shop.demo_payment_action(p_action text,p_id uuid,p_amount integer,p_outcome text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE
 a uuid:=shop.storefront_actor();
 current_row shop.demo_payment_scenarios%ROWTYPE;
 next_state text;
BEGIN
 IF a IS NULL OR NOT EXISTS(SELECT 1 FROM shop.local_users WHERE id=a AND NOT blocked) THEN
  RETURN jsonb_build_object('error','unauthorized');
 END IF;
 IF p_action='list' AND p_id IS NULL AND p_amount IS NULL AND p_outcome IS NULL THEN
  RETURN jsonb_build_object('mode','demo','currency','GEL','scenarios',coalesce((
   SELECT jsonb_agg(jsonb_build_object(
    'id',d.id,'amountMinor',d.amount_minor,'outcome',d.outcome,'state',d.state,'createdAt',d.created_at,
    'events',(SELECT jsonb_agg(jsonb_build_object('kind',e.kind,'amountMinor',e.amount_minor,'at',e.created_at)
        ORDER BY CASE e.kind WHEN 'created' THEN 0 WHEN 'refunded' THEN 2 ELSE 1 END)
       FROM shop.demo_payment_events e WHERE e.actor_id=a AND e.scenario_id=d.id))
      ORDER BY d.created_at DESC,d.id)
   FROM (SELECT * FROM shop.demo_payment_scenarios WHERE actor_id=a ORDER BY created_at DESC,id LIMIT 30) d
  ),'[]'::jsonb));
 END IF;
 IF p_id IS NULL OR p_action IS NULL OR p_action NOT IN ('create','pay','refund') THEN
  RETURN jsonb_build_object('error','invalid');
 END IF;
 IF p_action='create' THEN
  IF p_amount IS NULL OR p_amount NOT BETWEEN 1 AND 10000000 OR p_outcome IS NULL OR p_outcome NOT IN ('approve','decline') THEN
   RETURN jsonb_build_object('error','invalid');
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('easyshop:demo-payment:'||a::text,0));
 ELSE
  IF p_amount IS NOT NULL OR p_outcome IS NOT NULL THEN RETURN jsonb_build_object('error','invalid'); END IF;
 END IF;
 SELECT * INTO current_row FROM shop.demo_payment_scenarios WHERE actor_id=a AND id=p_id FOR UPDATE;
 IF NOT FOUND THEN
  IF p_action<>'create' THEN RETURN jsonb_build_object('error','not_found'); END IF;
  IF (SELECT count(*) FROM shop.demo_payment_scenarios WHERE actor_id=a)>=100 THEN
   RETURN jsonb_build_object('error','limit');
  END IF;
  INSERT INTO shop.demo_payment_scenarios(actor_id,id,amount_minor,outcome) VALUES(a,p_id,p_amount,p_outcome);
  INSERT INTO shop.demo_payment_events(actor_id,scenario_id,kind,amount_minor) VALUES(a,p_id,'created',p_amount);
  RETURN jsonb_build_object('mode','demo','id',p_id,'state','pending');
 END IF;
 IF p_action='create' THEN
  IF current_row.amount_minor<>p_amount OR current_row.outcome<>p_outcome THEN RETURN jsonb_build_object('error','conflict'); END IF;
  RETURN jsonb_build_object('mode','demo','id',p_id,'state',current_row.state);
 END IF;
 IF p_action='pay' AND current_row.state='pending' THEN
  next_state:=CASE current_row.outcome WHEN 'approve' THEN 'paid' ELSE 'declined' END;
 ELSIF p_action='refund' AND current_row.state='paid' THEN
  next_state:='refunded';
 ELSIF (p_action='pay' AND current_row.state IN ('paid','declined','refunded'))
    OR (p_action='refund' AND current_row.state='refunded') THEN
  RETURN jsonb_build_object('mode','demo','id',p_id,'state',current_row.state);
 ELSE
  RETURN jsonb_build_object('error','conflict');
 END IF;
 UPDATE shop.demo_payment_scenarios SET state=next_state WHERE actor_id=a AND id=p_id;
 INSERT INTO shop.demo_payment_events(actor_id,scenario_id,kind,amount_minor) VALUES(a,p_id,next_state,current_row.amount_minor);
 RETURN jsonb_build_object('mode','demo','id',p_id,'state',next_state);
END;
$$;
REVOKE ALL ON FUNCTION shop.demo_payment_action(text,uuid,integer,text) FROM PUBLIC,eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.demo_payment_action(text,uuid,integer,text) TO eshop_public_app;
COMMIT;
