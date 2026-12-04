# EasyShop incremental storefront release

The production storefront is `https://eshop-five-puce.vercel.app`. Do not test write paths using real customers or production orders. This checklist describes acceptance conditions, not claims that a feature is published.

## Release boundaries

- Maintain existing authentication, founder rules, storefront visibility, order links, stock reservations, immutable checkout agreement snapshots, and old image URLs.
- Preview a candidate on a separate `cloud/` ref, run exact-commit automated checks, and apply reviewed additive database migrations. Promote only the verified build. Keep the prior storefront serving until the exact candidate has passed.
- Use disposable PostgreSQL role and HTTP fixtures for buyer, seller, founder, and outsider writes. Never run this suite with a production connection. Logs and exports must not contain credentials, session tokens, private messages, addresses, or unneeded identifying fields.
- Publish functionality incrementally if a subset cannot be verified in the same rollout. No hidden or stub UI should count as complete. No payments, external messages, carrier requests, physical handoffs, or billable upgrades are required to test the flows.

## Acceptance matrix

| Items | Surface | Before marking complete |
| --- | --- | --- |
| 1–10 | Product discovery | Check Georgian catalog facets from available data, quick filters, comparison, exact codes, local recent history, account-bound named lists, shared selection, photo reviews, condition, and in-box content. |
| 11–15 | Open orders and shipments | Compare old and new order reads. Check seller deadline, stale quotes, before-dispatch address consent, durable parcels, and one-time pickup verification scoped to actual participants. |
| 16–20 | Aftercare | Test retry, return transitions, warranty promise, reorder preview with current price/stock, and founder complaint visibility without changing historical orders. |
| 21–30 | Seller tools | Test private packing slip, movement and thresholds, replenishment, real barcode/manual path, variant reservation protection, reply templates, time zones, role boundaries, and restore stability. |
| 31–40 | Founder tools | Check correlation IDs/redaction, preview, URL aliases, discontinued listing path, aggregate errors, media quota and impact, abuse controls, review decision, and guarded undo. |
| 41–50 | Growth and offline | Check price proposals and tiers, free-shipping threshold, opt-in reminders, sponsorship badges, aggregated conversion, wholesale inquiries, formula-safe CSV, translations, and offline leakage prevention. |

Fifty items do not mean fifty buttons. Where a capability already exists, extend and test its actual path rather than creating duplicate data or settings. Document deliberate scope limits in the release report.
