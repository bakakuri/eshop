CREATE TABLE shop.marketing_campaigns (
 id uuid PRIMARY KEY, name text NOT NULL CHECK(length(name) BETWEEN 1 AND 100),
 kind text NOT NULL CHECK(kind IN ('coupon','automatic','flash','personal')),
 code text UNIQUE CHECK(code ~ '^[A-Z0-9_-]{3,32}$'),
 target_user uuid REFERENCES shop.local_users(id),
 discount_type text NOT NULL CHECK(discount_type IN ('fixed','percent')),
 amount integer NOT NULL CHECK(amount>0 AND amount<=10000000),
 min_pence bigint NOT NULL DEFAULT 0 CHECK(min_pence>=0),
 starts_at timestamptz NOT NULL,ends_at timestamptz NOT NULL CHECK(ends_at>starts_at),
 max_uses integer NOT NULL CHECK(max_uses BETWEEN 1 AND 1000000),
 per_user integer NOT NULL CHECK(per_user BETWEEN 1 AND max_uses),active boolean NOT NULL DEFAULT true,
 CHECK((kind='coupon')=(code IS NOT NULL)),CHECK((kind='personal')=(target_user IS NOT NULL)),
 CHECK(discount_type<>'percent' OR amount<=10000)
);
CREATE TABLE shop.test_gift_cards (
 id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES shop.local_users(id),
 label text NOT NULL CHECK(length(label) BETWEEN 1 AND 100),
 value_pence integer NOT NULL CHECK(value_pence BETWEEN 1 AND 10000000),
 balance_pence integer NOT NULL CHECK(balance_pence BETWEEN 0 AND value_pence),
 expires_at timestamptz NOT NULL,active boolean NOT NULL DEFAULT true,created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE shop.order_marketing (
 order_id uuid PRIMARY KEY REFERENCES shop.local_orders(id),user_id uuid NOT NULL REFERENCES shop.local_users(id),
 campaign_id uuid REFERENCES shop.marketing_campaigns(id),campaign_name text,
 campaign_pence bigint NOT NULL CHECK(campaign_pence>=0),
 points_spent integer NOT NULL CHECK(points_spent>=0),gift_id uuid REFERENCES shop.test_gift_cards(id),
 gift_pence integer NOT NULL CHECK(gift_pence>=0),restored boolean NOT NULL DEFAULT false,
 CHECK((gift_id IS NULL)=(gift_pence=0))
);
CREATE INDEX order_marketing_campaign_idx ON shop.order_marketing(campaign_id,user_id) WHERE NOT restored;
CREATE TABLE shop.loyalty_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,user_id uuid NOT NULL REFERENCES shop.local_users(id),
 order_id uuid NOT NULL REFERENCES shop.local_orders(id),kind text NOT NULL CHECK(kind IN ('earn','spend','restore','reverse')),
 points integer NOT NULL CHECK(points<>0),created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(order_id,kind),CHECK((kind IN ('earn','restore'))=(points>0))
);
CREATE INDEX loyalty_events_user_idx ON shop.loyalty_events(user_id);
REVOKE ALL ON shop.marketing_campaigns,shop.test_gift_cards,shop.order_marketing,shop.loyalty_events FROM PUBLIC;
