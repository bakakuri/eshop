CREATE TABLE shop.local_users (
 id uuid PRIMARY KEY, email text NOT NULL UNIQUE CHECK(email=lower(email) AND length(email)<=254),
 display_name text NOT NULL CHECK(length(display_name) BETWEEN 1 AND 100),
 password_hash text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE shop.local_sessions (
 token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES shop.local_users(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL
);
CREATE INDEX local_sessions_expiry_idx ON shop.local_sessions(expires_at);
REVOKE ALL ON shop.local_users,shop.local_sessions FROM PUBLIC;
