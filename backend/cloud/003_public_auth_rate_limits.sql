-- Apply only with the approved public runtime role and scheduled cleanup in place.
-- Keep RLS on and do not expose this table via the Data API.
CREATE TABLE shop.public_auth_rate_limits (
 bucket text NOT NULL CHECK (bucket ~ '^[0-9a-f]{64}$'),
 window_start timestamptz NOT NULL,
 attempts integer NOT NULL CHECK(attempts BETWEEN 1 AND 40),
 PRIMARY KEY(bucket,window_start)
);
CREATE INDEX public_auth_rate_limits_expiry ON shop.public_auth_rate_limits(window_start);
ALTER TABLE shop.public_auth_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.public_auth_rate_limits FROM PUBLIC;
-- When a dedicated production runtime role is approved and created, grant only
-- SELECT/INSERT/UPDATE and a matching RLS policy to it. Run a trusted scheduled
-- cleanup for rows older than 1 hour; never give DELETE to the web role.
