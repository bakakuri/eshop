CREATE TABLE shop.b2b_companies (
 id uuid PRIMARY KEY, name text NOT NULL CHECK(length(name) BETWEEN 1 AND 120),
 owner_id uuid NOT NULL REFERENCES shop.local_users(id),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','suspended')),
 budget_pence bigint NOT NULL DEFAULT 0 CHECK(budget_pence BETWEEN 0 AND 1000000000000),
 committed_pence bigint NOT NULL DEFAULT 0 CHECK(committed_pence BETWEEN 0 AND budget_pence),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE shop.b2b_members (
 company_id uuid NOT NULL REFERENCES shop.b2b_companies(id),user_id uuid NOT NULL REFERENCES shop.local_users(id),
 role text NOT NULL CHECK(role IN ('owner','buyer','approver','viewer')),
 status text NOT NULL CHECK(status IN ('invited','active','revoked')),
 PRIMARY KEY(company_id,user_id)
);
CREATE UNIQUE INDEX b2b_one_membership ON shop.b2b_members(user_id) WHERE status IN ('active','invited');
CREATE TABLE shop.b2b_tiers (
 product_id text NOT NULL REFERENCES shop.catalog_products(id),min_qty integer NOT NULL CHECK(min_qty BETWEEN 1 AND 1000000),
 unit_pence bigint NOT NULL CHECK(unit_pence BETWEEN 0 AND 100000000000),active boolean NOT NULL DEFAULT true,
 PRIMARY KEY(product_id,min_qty)
);
CREATE TABLE shop.b2b_rfqs (
 id uuid PRIMARY KEY,company_id uuid NOT NULL REFERENCES shop.b2b_companies(id),requester_id uuid NOT NULL REFERENCES shop.local_users(id),
 product_id text NOT NULL REFERENCES shop.catalog_products(id),title text NOT NULL,quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 1000000),
 note text NOT NULL CHECK(length(note)<=1000),status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','quoted','rejected','converted','cancelled')),
 unit_pence bigint CHECK(unit_pence BETWEEN 0 AND 100000000000),expires_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((status IN ('quoted','converted'))=(unit_pence IS NOT NULL AND expires_at IS NOT NULL) OR status='cancelled')
);
CREATE TABLE shop.b2b_purchase_requests (
 id uuid PRIMARY KEY,company_id uuid NOT NULL REFERENCES shop.b2b_companies(id),requester_id uuid NOT NULL REFERENCES shop.local_users(id),
 request_id uuid NOT NULL,rfq_id uuid UNIQUE REFERENCES shop.b2b_rfqs(id),
 product_id text NOT NULL REFERENCES shop.catalog_products(id),title text NOT NULL,
 quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 1000000),unit_pence bigint NOT NULL CHECK(unit_pence>=0),
 total_pence bigint NOT NULL CHECK(total_pence=quantity*unit_pence AND total_pence BETWEEN 0 AND 1000000000000),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','cancelled')),
 reviewed_by uuid REFERENCES shop.local_users(id),created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(requester_id,request_id)
);
CREATE INDEX b2b_purchase_company ON shop.b2b_purchase_requests(company_id,created_at);
CREATE TABLE shop.b2b_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,company_id uuid NOT NULL REFERENCES shop.b2b_companies(id),
 actor_id uuid NOT NULL REFERENCES shop.local_users(id),action text NOT NULL,target text NOT NULL,created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON shop.b2b_companies,shop.b2b_members,shop.b2b_tiers,shop.b2b_rfqs,shop.b2b_purchase_requests,shop.b2b_events FROM PUBLIC;
