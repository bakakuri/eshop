# V40.1 / V40.2 — Supabase-ready catalog + Auth

Existing frontend and data.json untouched. Private normalized catalog extends the original read-only API database, not a second production source. Inventory is unverified demo data; never treat it as available real stock. Explicit variant rows only when real combination data exists; no manufactured prices, inventory or images. No checkout or public mutation endpoints yet. Normalized writes and REST synchronization must be implemented together in the next phase.

## Deploy to a dedicated Supabase project (never a shared unrelated project)
Configure DATABASE_URL in backend/.env with migration credentials using Supabase's documented TLS settings. From backend:
1. npm install
2. npm run migrate
3. npm run seed
4. node --env-file-if-exists=.env src/migrate-v40.mjs
5. node --env-file-if-exists=.env src/seed-v40.mjs

Use a separate limited runtime database account with USAGE on shop and SELECT on the needed catalog tables; do not grant writes. Configure email provider, email confirmation required, minimum password length 12, approved site/redirect URLs, SMTP, rate limits and CAPTCHA before deployment. No service role key in browser or Git. SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY enable the backend GET /api/v1/auth/me. Browser-side auth-client.mjs exposes signUp/signIn/refresh/signOut/recover; no frontend integration or persistent token storage yet. Email verification and recovery links require actual UI callback integration. Direct provider login flow must be tested with real test mailboxes; CI only mocks the provider and emulates auth.uid in Postgres.

## Test
Existing workflow plus V40 workflow. The SQL test fixture is CI-only and must never be run against hosted Supabase. RLS policies are tested with isolated roles in PostgreSQL. Supabase live authentication, SMTP, advisor checks and production deployment require the dedicated project.
