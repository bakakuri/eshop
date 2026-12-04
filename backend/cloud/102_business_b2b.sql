BEGIN;
CREATE TABLE shop.business_companies(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL UNIQUE REFERENCES shop.local_users(id),
 name text NOT NULL CHECK(length(name) BETWEEN 2 AND 120), status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','suspended')),
 budget_minor bigint NOT NULL DEFAULT 0 CHECK(budget_minor BETWEEN 0 AND 1000000000),
 committed_minor bigint NOT NULL DEFAULT 0 CHECK(committed_minor>=0 AND committed_minor<=budget_minor),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE TABLE shop.business_members(
 company_id uuid NOT NULL REFERENCES shop.business_companies(id) ON DELETE CASCADE,
 user_id uuid PRIMARY KEY REFERENCES shop.local_users(id) ON DELETE CASCADE,
 role text NOT NULL CHECK(role IN ('owner','buyer','approver','viewer'))
);
CREATE INDEX business_members_company ON shop.business_members(company_id);
CREATE TABLE shop.business_invites(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES shop.business_companies(id) ON DELETE CASCADE,
 role text NOT NULL CHECK(role IN ('buyer','approver','viewer')),
 expires_at timestamptz NOT NULL DEFAULT (statement_timestamp()+interval '7 days')
);
CREATE INDEX business_invites_company ON shop.business_invites(company_id);
CREATE TABLE shop.business_rfqs(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES shop.business_companies(id),
 requester_id uuid NOT NULL REFERENCES shop.local_users(id), store_id uuid NOT NULL REFERENCES shop.seller_stores(id),
 seller_user_id uuid NOT NULL REFERENCES shop.local_users(id), product_id text NOT NULL,
 product_title text NOT NULL, quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 100000),
 note text NOT NULL CHECK(length(note)<=500), status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','quoted','declined')),
 unit_minor bigint CHECK(unit_minor BETWEEN 1 AND 100000000), expires_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 CHECK((status='quoted')=(unit_minor IS NOT NULL AND expires_at IS NOT NULL))
);
CREATE INDEX business_rfq_company ON shop.business_rfqs(company_id,created_at DESC);
CREATE INDEX business_rfq_seller ON shop.business_rfqs(seller_user_id,created_at DESC);
CREATE UNIQUE INDEX business_pending_rfq_unique ON shop.business_rfqs(company_id,product_id) WHERE status='pending';
CREATE TABLE shop.business_requests(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES shop.business_companies(id),
 rfq_id uuid NOT NULL UNIQUE REFERENCES shop.business_rfqs(id), requester_id uuid NOT NULL REFERENCES shop.local_users(id),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','cancelled')),
 total_minor bigint NOT NULL CHECK(total_minor BETWEEN 1 AND 1000000000), reviewer_id uuid REFERENCES shop.local_users(id),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE INDEX business_requests_company ON shop.business_requests(company_id,created_at DESC);
ALTER TABLE shop.business_companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.business_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.business_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.business_rfqs ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.business_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.business_companies,shop.business_members,shop.business_invites,shop.business_rfqs,shop.business_requests FROM PUBLIC,eshop_public_app,eshop_owner_runtime,eshop_app;

CREATE FUNCTION shop.business_b2b(op text, p jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=shop.storefront_actor(); actor_founder boolean; m shop.business_members%ROWTYPE; company shop.business_companies%ROWTYPE;
 inv shop.business_invites%ROWTYPE; r shop.business_rfqs%ROWTYPE; pr shop.business_requests%ROWTYPE;
 seller uuid; st uuid; title text; qty integer; total bigint; changed integer;
BEGIN
 SELECT u.is_founder AND u.role='admin' INTO actor_founder FROM shop.local_users u WHERE u.id=a AND NOT u.blocked;
 IF NOT FOUND THEN RETURN jsonb_build_object('error','forbidden'); END IF;
 IF op<>'view' THEN PERFORM pg_advisory_xact_lock(hashtextextended('easyshop-business-b2b:'||a::text,0)); END IF;
 SELECT * INTO m FROM shop.business_members bm WHERE bm.user_id=a;
 IF op NOT IN ('view','company_review','rfq_quote','rfq_decline') AND m.company_id IS NOT NULL THEN
  SELECT * INTO company FROM shop.business_companies bc WHERE bc.id=m.company_id FOR UPDATE;
  SELECT * INTO m FROM shop.business_members bm WHERE bm.user_id=a;
  IF m.company_id IS DISTINCT FROM company.id THEN RETURN jsonb_build_object('error','conflict'); END IF;
 ELSIF m.company_id IS NOT NULL THEN
  SELECT * INTO company FROM shop.business_companies bc WHERE bc.id=m.company_id;
 END IF;
 IF op='view' THEN
  RETURN jsonb_build_object(
   'company',CASE WHEN company.id IS NOT NULL THEN jsonb_build_object('id',company.id,'name',company.name,'status',company.status,
     'role',m.role,'budget',company.budget_minor,'committed',company.committed_minor) END,
   'companies',CASE WHEN actor_founder THEN coalesce((SELECT jsonb_agg(x) FROM
     (SELECT bc.id,bc.name,bc.status FROM shop.business_companies bc ORDER BY (bc.status='pending') DESC,bc.created_at DESC LIMIT 100)x),'[]'::jsonb) END,
   'members',coalesce((SELECT jsonb_agg(x) FROM
     (SELECT bm.user_id AS id,bm.role,u.display_name AS name FROM shop.business_members bm JOIN shop.local_users u ON u.id=bm.user_id
      WHERE bm.company_id=company.id AND (m.role='owner' OR company.status='approved') ORDER BY bm.role,u.display_name LIMIT 30)x),'[]'::jsonb),
   'invites',coalesce((SELECT jsonb_agg(x) FROM
     (SELECT i.id,i.role,i.expires_at FROM shop.business_invites i WHERE m.role='owner' AND i.company_id=company.id AND i.expires_at>now() ORDER BY i.expires_at LIMIT 30)x),'[]'::jsonb),
   'rfqs',coalesce((SELECT jsonb_agg(x) FROM
     (SELECT b.id,b.product_id,b.product_title,b.quantity,b.status,b.unit_minor,b.expires_at,b.note,
        EXISTS(SELECT 1 FROM shop.business_requests bpr WHERE bpr.rfq_id=b.id) AS converted
      FROM shop.business_rfqs b WHERE b.company_id=company.id ORDER BY b.created_at DESC LIMIT 100)x),'[]'::jsonb),
   'sellerRfqs',coalesce((SELECT jsonb_agg(x) FROM
     (SELECT b.id,b.product_id,b.product_title,b.quantity,b.status,b.unit_minor,b.expires_at,b.note,bc.name AS company
      FROM shop.business_rfqs b JOIN shop.business_companies bc ON bc.id=b.company_id
      WHERE b.seller_user_id=a AND bc.status='approved' AND EXISTS(SELECT 1 FROM shop.seller_stores ss WHERE ss.id=b.store_id AND ss.owner_id=a)
      ORDER BY b.created_at DESC LIMIT 100)x),'[]'::jsonb),
   'requests',coalesce((SELECT jsonb_agg(x) FROM
     (SELECT bpr.id,bpr.status,bpr.total_minor,bpr.requester_id=a AS mine,b.product_title,b.quantity
      FROM shop.business_requests bpr JOIN shop.business_rfqs b ON b.id=bpr.rfq_id
      WHERE bpr.company_id=company.id ORDER BY bpr.created_at DESC LIMIT 100)x),'[]'::jsonb),
   'catalog',CASE WHEN company.status='approved' AND m.role IN ('owner','buyer') THEN coalesce((SELECT jsonb_agg(x) FROM
     (SELECT cp.id,cp.title FROM shop.growth_product_settings gs JOIN shop.catalog_products cp ON cp.id=gs.product_id
      JOIN shop.product_details pd ON pd.product_id=cp.id JOIN shop.seller_stores ss ON ss.id=pd.seller_id
      WHERE gs.wholesale AND cp.currency='GEL' AND ss.owner_id<>a AND shop.storefront_public_product(cp.id)
      ORDER BY cp.title,cp.id LIMIT 150)x),'[]'::jsonb) ELSE '[]'::jsonb END);
 ELSIF op='company_create' THEN
  IF m.user_id IS NOT NULL THEN RETURN jsonb_build_object('error','conflict'); END IF;
  INSERT INTO shop.business_companies(owner_id,name) VALUES(a,p->>'name') RETURNING * INTO company;
  INSERT INTO shop.business_members VALUES(company.id,a,'owner');
 ELSIF op='company_review' THEN
  IF NOT actor_founder THEN RETURN jsonb_build_object('error','forbidden'); END IF;
  IF company.id IS NOT NULL AND (p->>'id')::uuid=company.id THEN RETURN jsonb_build_object('error','forbidden'); END IF;
  UPDATE shop.business_companies SET status=p->>'status' WHERE id=(p->>'id')::uuid AND
   ((status='pending' AND p->>'status' IN ('approved','rejected')) OR (status='approved' AND p->>'status'='suspended') OR (status='suspended' AND p->>'status'='approved'));
  IF NOT FOUND THEN RETURN jsonb_build_object('error','conflict'); END IF;
 ELSIF op='invite_accept' THEN
  IF m.user_id IS NOT NULL THEN RETURN jsonb_build_object('error','conflict'); END IF;
  SELECT * INTO inv FROM shop.business_invites WHERE id=(p->>'id')::uuid AND expires_at>statement_timestamp();
  IF NOT FOUND THEN RETURN jsonb_build_object('error','unavailable'); END IF;
  PERFORM 1 FROM shop.business_companies bc WHERE bc.id=inv.company_id AND bc.status='approved' FOR UPDATE;
  IF NOT FOUND OR (SELECT count(*) FROM shop.business_members bm WHERE bm.company_id=inv.company_id)>=30 THEN
   RETURN jsonb_build_object('error','unavailable'); END IF;
  DELETE FROM shop.business_invites i WHERE i.id=inv.id RETURNING * INTO inv;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','unavailable'); END IF;
  INSERT INTO shop.business_members VALUES(inv.company_id,a,inv.role);
 ELSIF op IN ('rfq_quote','rfq_decline') THEN
  SELECT * INTO r FROM shop.business_rfqs b WHERE b.id=(p->>'id')::uuid AND b.seller_user_id=a;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','unavailable'); END IF;
  PERFORM 1 FROM shop.business_companies bc WHERE bc.id=r.company_id AND bc.status='approved' FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM shop.seller_stores ss WHERE ss.id=r.store_id AND ss.owner_id=a) THEN
   RETURN jsonb_build_object('error','unavailable'); END IF;
  IF op='rfq_quote' AND (NOT shop.storefront_public_product(r.product_id) OR shop.community_product_store(r.product_id) IS DISTINCT FROM r.store_id OR
   (SELECT cp.currency FROM shop.catalog_products cp WHERE cp.id=r.product_id) IS DISTINCT FROM 'GEL' OR (p->>'minor')::bigint*r.quantity>1000000000) THEN
   RETURN jsonb_build_object('error','invalid'); END IF;
  UPDATE shop.business_rfqs SET status=CASE WHEN op='rfq_quote' THEN 'quoted' ELSE 'declined' END,
   unit_minor=CASE WHEN op='rfq_quote' THEN (p->>'minor')::bigint END,
   expires_at=CASE WHEN op='rfq_quote' THEN statement_timestamp()+interval '14 days' END WHERE id=r.id AND status='pending';
  IF NOT FOUND THEN RETURN jsonb_build_object('error','conflict'); END IF;
 ELSE
  IF company.id IS NULL OR company.status<>'approved' THEN RETURN jsonb_build_object('error','forbidden'); END IF;
  IF op IN ('budget_set','invite_create','invite_revoke','member_update') THEN
   IF m.role<>'owner' THEN RETURN jsonb_build_object('error','forbidden'); END IF;
   IF op='budget_set' THEN
    total:=(p->>'minor')::bigint;
    IF total<company.committed_minor THEN RETURN jsonb_build_object('error','budget'); END IF;
    UPDATE shop.business_companies SET budget_minor=total WHERE id=company.id;
   ELSIF op='invite_create' THEN
    DELETE FROM shop.business_invites WHERE company_id=company.id AND expires_at<=now();
    IF (SELECT count(*) FROM shop.business_invites WHERE company_id=company.id)>=25 THEN RETURN jsonb_build_object('error','limit'); END IF;
    INSERT INTO shop.business_invites(company_id,role) VALUES(company.id,p->>'role');
   ELSIF op='invite_revoke' THEN
    DELETE FROM shop.business_invites WHERE company_id=company.id AND id=(p->>'id')::uuid;
    IF NOT FOUND THEN RETURN jsonb_build_object('error','unavailable'); END IF;
   ELSE
    IF p->>'role'='revoked' THEN
     DELETE FROM shop.business_members WHERE company_id=company.id AND user_id=(p->>'id')::uuid AND role<>'owner';
    ELSE UPDATE shop.business_members SET role=p->>'role' WHERE company_id=company.id AND user_id=(p->>'id')::uuid AND role<>'owner';
    END IF;
    IF NOT FOUND THEN RETURN jsonb_build_object('error','unavailable'); END IF;
   END IF;
  ELSIF op IN ('rfq_create','request_create') THEN
   IF m.role NOT IN ('owner','buyer') THEN RETURN jsonb_build_object('error','forbidden'); END IF;
   IF op='rfq_create' THEN
    SELECT ss.owner_id,ss.id,cp.title INTO seller,st,title FROM shop.catalog_products cp
     JOIN shop.product_details pd ON pd.product_id=cp.id JOIN shop.seller_stores ss ON ss.id=pd.seller_id
     JOIN shop.growth_product_settings gs ON gs.product_id=cp.id
     WHERE cp.id=p->>'product' AND gs.wholesale AND cp.currency='GEL' AND shop.storefront_public_product(cp.id) AND ss.owner_id<>a
     AND NOT EXISTS(SELECT 1 FROM shop.business_members bm WHERE bm.user_id=ss.owner_id AND bm.company_id=company.id);
    IF NOT FOUND THEN RETURN jsonb_build_object('error','unavailable'); END IF;
    IF (SELECT count(*) FROM shop.business_rfqs b WHERE b.company_id=company.id AND b.created_at>now()-interval '1 day')>=25
     THEN RETURN jsonb_build_object('error','limit'); END IF;
    INSERT INTO shop.business_rfqs(company_id,requester_id,store_id,seller_user_id,product_id,product_title,quantity,note)
     VALUES(company.id,a,st,seller,p->>'product',title,(p->>'quantity')::int,p->>'note')
     ON CONFLICT(company_id,product_id) WHERE status='pending' DO NOTHING;
    IF NOT FOUND THEN RETURN jsonb_build_object('error','conflict'); END IF;
   ELSE
    SELECT * INTO r FROM shop.business_rfqs b WHERE b.id=(p->>'id')::uuid AND b.company_id=company.id AND b.status='quoted' AND b.expires_at>now();
    IF NOT FOUND THEN RETURN jsonb_build_object('error','unavailable'); END IF;
    INSERT INTO shop.business_requests(company_id,rfq_id,requester_id,total_minor) VALUES(company.id,r.id,a,r.quantity*r.unit_minor) ON CONFLICT(rfq_id) DO NOTHING;
    IF NOT FOUND THEN RETURN jsonb_build_object('error','conflict'); END IF;
   END IF;
  ELSIF op IN ('request_review','request_cancel') THEN
   SELECT * INTO pr FROM shop.business_requests bpr WHERE bpr.id=(p->>'id')::uuid AND bpr.company_id=company.id;
   IF NOT FOUND THEN RETURN jsonb_build_object('error','unavailable'); END IF;
   IF op='request_review' THEN
    IF m.role NOT IN ('owner','approver') OR pr.requester_id=a THEN RETURN jsonb_build_object('error','forbidden'); END IF;
    IF pr.status<>'pending' THEN RETURN jsonb_build_object('error','conflict'); END IF;
    IF p->>'status'='approved' THEN
     IF NOT EXISTS(SELECT 1 FROM shop.business_rfqs b WHERE b.id=pr.rfq_id AND b.expires_at>now() AND shop.storefront_public_product(b.product_id)
       AND shop.community_product_store(b.product_id)=b.store_id AND EXISTS(SELECT 1 FROM shop.catalog_products cp WHERE cp.id=b.product_id AND cp.currency='GEL'))
     THEN RETURN jsonb_build_object('error','unavailable'); END IF;
     IF company.committed_minor+pr.total_minor>company.budget_minor THEN RETURN jsonb_build_object('error','budget'); END IF;
     UPDATE shop.business_companies SET committed_minor=committed_minor+pr.total_minor WHERE id=company.id;
    END IF;
    UPDATE shop.business_requests SET status=p->>'status',reviewer_id=a WHERE id=pr.id;
   ELSE
    IF m.role<>'owner' AND (pr.requester_id<>a OR pr.status<>'pending') THEN RETURN jsonb_build_object('error','forbidden'); END IF;
    IF pr.status NOT IN ('approved','pending') THEN RETURN jsonb_build_object('error','conflict'); END IF;
    IF pr.status='approved' THEN UPDATE shop.business_companies SET committed_minor=committed_minor-pr.total_minor WHERE id=company.id; END IF;
    UPDATE shop.business_requests SET status='cancelled' WHERE id=pr.id;
   END IF;
  ELSE RETURN jsonb_build_object('error','invalid'); END IF;
 END IF;
 RETURN jsonb_build_object('ok',true);
END;
$$;
REVOKE ALL ON FUNCTION shop.business_b2b(text,jsonb) FROM PUBLIC,eshop_app,eshop_owner_runtime;
GRANT EXECUTE ON FUNCTION shop.business_b2b(text,jsonb) TO eshop_public_app;
COMMIT;
