# ShopEasy backend V40.0 — catalog foundation

Isolated first phase. Existing frontend and data.json are unchanged. The API is read-only and not yet connected to the frontend. The seed contains demo products, not verified sellable stock. It preserves GBP and the original product payload, option groups and PNG paths without fabricating variant inventory or prices.

## Local setup (Node 24, PostgreSQL)
Create a dedicated database, copy .env.example to .env in this directory, and replace DATABASE_URL. For a managed PostgreSQL provider use its documented TLS connection settings; do not disable certificate validation. Run:
```sh
cd backend
npm install
npm run migrate
npm run seed
npm start
```
The default bind address is 127.0.0.1:8081. Frontend can continue on 8080. No production service or secrets are provisioned by this branch. Before public deployment separate migration and read-only runtime DB roles; do not use database-owner credentials for the API. Protect any future write API with server-side authorization.

## Endpoints
GET /api/health
GET /api/v1/categories (active product counts, not full taxonomy)
GET /api/v1/products?limit=50&offset=0&category=fashion&sort=price_asc
GET /api/v1/products/portable-speaker

Search with q; sort id, price_asc or price_desc; limit 1–100. The seed is idempotent and never overwrites existing IDs. Test only on a fresh isolated database: npm run migrate, npm run seed, npm test. CI runs PostgreSQL integration tests.

## Next phases
1. Full taxonomy and normalized catalog, variants and inventory; media migration.
2. Auth, customer/seller/admin roles, authorization and tenant boundaries.
3. Frontend API adapter and removal of localStorage as authoritative business data.
4. Cart, transactional stock reservations, orders, idempotency, checkout and payment provider integration.
5. Admin/seller workflows, shipping, returns, audit logs, backups and production deployment.
