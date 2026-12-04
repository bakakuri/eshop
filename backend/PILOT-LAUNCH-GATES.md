# EasyShop — საცდელი გაშვების კარიბჭე

This checklist tracks the 4 December 2026 audit, not a certification. Passing the demo release does not authorize real payments, commercial hosting changes, real payouts, or a production database restore.

## Safe scope for this release

| Audit items | Implemented or being exercised in this release | Still required before commercial launch |
| --- | --- | --- |
| 01, 20, 21 | Label and separate the public demo catalogue without deleting products or invalidating existing order history. | Merchant and supplier verify descriptions, rights, prices, variants, stock and which items are actually sold. |
| 02–11, 12–14 | Existing isolated card and order demo remains operational. | Confirm merchant of record, settlement responsibilities, market, PSP and courier; sandbox authorization, status verification, ledger, refunds, invoices and controlled pilot. |
| 15–19 | Replace misleading design placeholders on the demo information page with the current demo rules and an in-app support link. | Owner confirms legal identity, contact, retention and vendors; legal review covers sale conditions, returns and consumer information. This demo page is not a complete privacy policy or terms for real sales. |
| 22 | Hosting decision documented. | Confirm commercial plan/domain and approved budget. Do not start a subscription automatically. |
| 23, 27, 28 | Dependency patch, fresh audit, observed CSP in report-only mode and current allowlists. | Keep dependency gating and review CSP observations before enforcement. Decide abuse controls with operational traffic evidence. |
| 24–26, 29 | Session and role boundaries preserved. | Founder recovery/MFA decision, full rights matrix and secrets rotation drill; buyer verification/reset remains deferred. |
| 30–34 | Runbook, isolated comparison, explicit localhost asset boundary, CI browser gates and a public read-only health endpoint. | Confirm production backup coverage including files, approved target and owners; perform an actual hosted recovery drill; consolidate production branch policy and operational alerts. |
| 35–56 | Existing core regression suite and corrected key browser flows. | Re-evaluate the normal buyer, new merchant and founder controls with production-equivalent roles once the live-order workflow is chosen; verify branding assets and supplier inventory. |
| 57–63 | Load role-specific assets only where needed; demo/public modes distinct. | Measure actual mobile speed and CDN/stock constraints; add monitored real purchase UX, search and real reporting. |
| 64–68 | Do not remove operational modules or test products. | B2B, marketing and loyalty, warehouse expansion, international selling and catalogue growth follow the first working merchant pilot. |

## Decisions needed from the operator

- First market and currency; recommended test scope is Georgia, GEL, one EasyShop store, no live keys.
- Which legal entity is the seller/merchant, whether the marketplace or its merchants collect funds, and how refunds, commissions and payouts are handled.
- Checkout provider and approval for a sandbox account. Don't send credentials by chat; configure secrets in the deployment environment after the provider is approved.
- Courier or pickup for the first pilot, territory and rates, tracking, who handles an exception.
- Merchant legal name, registration/contact details, and reviewed sales/privacy/returns text.
- Approved commercial hosting/domain and recovery target. No paid resources without a clear approved commitment.

[Bank of Georgia payment documentation](https://api.bog.ge/docs/en/payments-addons/standard-process/) documents full or partial refunds and asynchronous callbacks. [TBC Checkout split payments](https://developers.tbcbank.ge/docs/checkout-create-checkout-payment-with-split) documents a split flow; individual merchant eligibility, platform settlement and contractual responsibility must still be confirmed. Neither bank has been contacted.

## Before any real transaction

1. Recover a hosted database backup and independently archived media to an approved isolated environment. Verify counts, objects and authentication; do not restore over production. See [Supabase backups](https://supabase.com/docs/guides/platform/backups).
2. Exercise payment creation, verified provider notifications, pending/expired handling, decline/retry, exact paid amount/currency, stock release and late capture. Use the actual provider sandbox.
3. Exercise delivery, dispute, partial/full refunds, reconciliation, merchant balances and payout reporting; never reuse demo IDs or ledger.
4. Sign off legal/site copy, merchant identity, support and privacy. Verify staging roles separately, plus mobile and accessibility.
5. Check the release commit, health and provider status. Establish an owner, documented alert recipient, halt switch and handling for orders already in flight.
