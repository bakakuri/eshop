Seller workspace (#21–30)
=========================

Production wiring: add cloud migrations 088, 089 and 090 before enabling the new assets. No existing records are rewritten. The public route uses the usual authenticated owner-runtime relationship for private operations. The companion public-hours endpoint exposes only approved stores' hours and time zone.

- Packing slips show the most recent 100 eligible paid, preparing, shipped or delivered purchase conversations, excluding approved cancellations; print-safe with order reference, SKU, quantity and option selection, no buyer identity, addresses or prices.
- Stock history begins when the trigger is installed. It independently logs on-hand and reserved edits to product and variant inventory; the UI displays the last 100. Staff cannot read this history.
- Low-stock thresholds are seller product settings (stock minus reservations). The restock queue is explicitly managed: no automatic purchasing or third-party notification.
- Barcode lookup only searches this store's products. Camera scanning uses the platform's BarcodeDetector on supported secure-context browsers; manual barcode/SKU is always available, and camera use stops on navigation or hide.
- The exact variant matrix edits inventory quantities of existing enabled combinations, preserves their IDs/prices/holds, and rejects stale observations. Defining new combinations and the independent overall stock remain in the listing editor.
- Templates are seller-private and only insert into the chat draft; the actual chat send is unchanged.
- Public hours are a timezone and one same-day interval per day (or closed). No holiday overrides or overnight intervals.
- Store owner may grant or revoke a store-scoped order-manifest role to an existing customer account. This allows reading, printing and toggling an internal packing checkbox on eligible orders; no order-status mutations, private customer/payment data, messages, catalog/admin or price access; no invitations are sent. Staff access is assessed by the server on each read and fresh print request.
- Restore retains the product ID and SKU, checks current publication readiness, and respects other database restrictions. If it cannot publish, archive status is left intact.

Tests:
- `ESHOP_DISPOSABLE_DB=yes DATABASE_URL=postgresql://…@127.0.0.1/… node backend/test/seller-operations-db.mjs` after baseline and local migrations (use a fresh disposable DB without the cloud migrations; the test loads the hosted fixtures).
- `PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs CHROMIUM_BIN=/path/to/chromium node backend/test/seller-operations-mobile.mjs` tests 390px mobile DOM behavior with a local fixture server; real DB and HTTP authorization are verified independently above.
