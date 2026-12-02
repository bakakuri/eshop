CREATE TABLE shop.test_financial_events (
 id uuid PRIMARY KEY,
 order_id uuid NOT NULL REFERENCES shop.local_orders(id),
 kind text NOT NULL CHECK(kind IN ('capture','refund')),
 amount_pence bigint NOT NULL CHECK(amount_pence>=0),
 seller_pence bigint NOT NULL CHECK(seller_pence>=0),
 platform_pence bigint NOT NULL CHECK(platform_pence>=0),
 commission_pence bigint NOT NULL CHECK(commission_pence>=0 AND commission_pence<=platform_pence),
 actor_id uuid NOT NULL REFERENCES shop.local_users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(order_id,kind), CHECK(amount_pence=seller_pence+platform_pence)
);
CREATE TABLE shop.test_seller_ledger (
 event_id uuid NOT NULL REFERENCES shop.test_financial_events(id),
 seller_id uuid NOT NULL REFERENCES shop.seller_stores(id),
 net_pence bigint NOT NULL CHECK(net_pence>=0),
 commission_pence bigint NOT NULL CHECK(commission_pence>=0),
 PRIMARY KEY(event_id,seller_id)
);
CREATE INDEX test_seller_ledger_seller_idx ON shop.test_seller_ledger(seller_id);
CREATE TABLE shop.test_payment_attempts (
 user_id uuid NOT NULL REFERENCES shop.local_users(id),
 request_id uuid NOT NULL,
 order_id uuid NOT NULL REFERENCES shop.local_orders(id),
 outcome text NOT NULL CHECK(outcome IN ('success','declined')),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,request_id)
);
CREATE TABLE shop.test_invoices (
 order_id uuid PRIMARY KEY REFERENCES shop.local_orders(id),
 invoice_no bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 issued_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE shop.test_refund_requests (
 id uuid PRIMARY KEY,
 order_id uuid NOT NULL UNIQUE REFERENCES shop.local_orders(id),
 reason text NOT NULL CHECK(length(reason) BETWEEN 1 AND 500),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 created_at timestamptz NOT NULL DEFAULT now(),
 reviewed_at timestamptz,
 reviewed_by uuid REFERENCES shop.local_users(id),
 CHECK((status='pending' AND reviewed_at IS NULL AND reviewed_by IS NULL) OR (status<>'pending' AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL))
);
CREATE FUNCTION shop.test_finance_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN RAISE EXCEPTION 'Immutable test financial journal' USING ERRCODE='23514'; END $$;
CREATE TRIGGER test_events_immutable BEFORE UPDATE OR DELETE ON shop.test_financial_events FOR EACH ROW EXECUTE FUNCTION shop.test_finance_immutable();
CREATE TRIGGER test_ledger_immutable BEFORE UPDATE OR DELETE ON shop.test_seller_ledger FOR EACH ROW EXECUTE FUNCTION shop.test_finance_immutable();
CREATE TRIGGER test_invoice_immutable BEFORE UPDATE OR DELETE ON shop.test_invoices FOR EACH ROW EXECUTE FUNCTION shop.test_finance_immutable();
REVOKE ALL ON shop.test_financial_events,shop.test_seller_ledger,shop.test_payment_attempts,shop.test_invoices,shop.test_refund_requests FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION shop.test_finance_immutable() FROM PUBLIC;
