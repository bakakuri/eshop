CREATE SCHEMA IF NOT EXISTS shop;
CREATE TABLE IF NOT EXISTS shop.catalog_products (
  id text PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 160),
  payload jsonb NOT NULL,
  category text GENERATED ALWAYS AS (payload->>'category') STORED NOT NULL,
  title text GENERATED ALWAYS AS (payload->>'title') STORED NOT NULL,
  brand text GENERATED ALWAYS AS (payload->>'brand') STORED NOT NULL,
  status text GENERATED ALWAYS AS (payload->>'status') STORED NOT NULL,
  currency text GENERATED ALWAYS AS (payload->>'currency') STORED NOT NULL,
  price numeric GENERATED ALWAYS AS ((payload->>'price')::numeric) STORED NOT NULL,
  stock integer GENERATED ALWAYS AS ((payload->>'stock')::integer) STORED NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (jsonb_typeof(payload) = 'object'),
  CHECK ((payload->>'id') IS NOT NULL AND payload->>'id' = id),
  CHECK (length(title) > 0 AND length(category) > 0),
  CHECK (price >= 0 AND price <= 1000000000 AND price = round(price,2)),
  CHECK (stock >= 0),
  CHECK (currency ~ '^[A-Z]{3}$'),
  CHECK (status IN ('active','draft','archived','inactive'))
);
CREATE INDEX IF NOT EXISTS catalog_active_category_id_idx ON shop.catalog_products(category,id) WHERE status='active';
CREATE INDEX IF NOT EXISTS catalog_active_price_idx ON shop.catalog_products(price,id) WHERE status='active';
-- Prevent implicit access from public database roles. Grant read access to a dedicated runtime role only.
REVOKE ALL ON SCHEMA shop FROM PUBLIC;
REVOKE ALL ON TABLE shop.catalog_products FROM PUBLIC;
