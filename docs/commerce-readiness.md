# EasyShop commerce readiness

Run the aggregate check against a disposable or staging database that already has the commerce schema. The command does not change anything:

```sh
node scripts/check-commerce-readiness.mjs --help
# Set ESHOP_READINESS_DATABASE_URL securely before running:
node scripts/check-commerce-readiness.mjs
```

A loopback database is the default acceptable target. A remote or explicitly production-marked environment also requires `--allow-remote-read-only`, and remote connections must specify `sslmode=verify-full`. Use a database role granted only the required read access where feasible. The script refuses results from roles whose access is restricted by row-level security, rather than misreporting filtered counts as zero. Don't put database credentials in chat, source, or command-line history.

The report separates informational manufacturer models in this checkout's file from active marketplace listings. Its conservative physical-stock count requires a real listing, a positive GEL price, an active approved seller, enabled category ancestry, and available verified inventory, including an enabled verified option when the product has stored variants. It does not reserve anything or guarantee an order can be placed. Courier gaps count distinct stores with such stock for each of the checkout’s three supported cities. The review counts use the public catalog and approved feedback, and show whether buyer-confirmed delivery evidence is available. The private local-order feedback store is excluded.

This is not a launch approval. It does not test production deployment, perform a backup restore, verify live payments or issue a refund, certify carrier service, or confirm supplier inventory externally. Independently rehearse a restore and exercise one complete order through buyer, seller and founder views before opening a fulfillment pilot.

## Before the first real listing

Confirm the seller can fulfill the exact model and variants, has permission to use the photos, and supplies a current GEL sale price, physical quantity (per variant where relevant), and a delivery or pickup policy. Verification is separate from making a listing visible: publishing a page, importing reference models, and approving a marketplace seller are not inventory verification. If the deployed admin workflow cannot record that verification yet, treat the listing as not ready. Never mark an entire catalog verified or infer sellable inventory from public manufacturer pages.

## Local-order inventory and release checks

Apply the compatibility migrations in a staging environment in order: `122_local_checkout_inventory.sql`, `123_local_checkout_verified_reviews.sql`, then `124_founder_stock_verification.sql`. Do not apply these to a production database until a restore point exists and the newly deployed app and migration order have been agreed. Legacy sample orders remain isolated.

For a real listing, open the founder catalog’s readiness report and select **ფიზიკური მარაგის დადასტურება**. Compare the exact product and variant quantities against the physical record before entering the private evidence reference. The save will reject a stale snapshot and does not change quantity. Replenishment and SKU or variant identity changes require new verification.

A local order reserves normalized physical stock when created. Confirmation keeps the reservation; dispatch deducts it. Expired and cancelled reservations and approved pre-dispatch cancels release it. A refund for goods already sent does not add stock back; verify a physical return before replenishing. The buyer's receipt is required before a review can enter moderation. The local confirmation never moves money, even when the order is ready to ship.

Before expanding the pilot, verify checkout on physical devices, monitoring alerts, courier handoff and aggregate readiness with one real product. A phased rollout and completed backups are operational tasks, not something the code can assert for the live store.
