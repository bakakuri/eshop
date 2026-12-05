# Marketplace pilot: 20 improvements

| Items | Behavior |
|---|---|
| 1 | Compact 24-hour New Rustavi pickup card, only for the approved pilot shop and published pickup terms. No public meeting address or courier claim. |
| 2–3 | Show the selected variant's configured photos, otherwise explicitly label the general image; never fabricate the contents of the box. |
| 4–5 | Search common Georgian/Latin spellings and exact model codes. Empty results allow clearing only the indicated filter. |
| 6–7 | Preserve cart lines on price, availability and stock changes. Explicitly block invalid selections and allow undo of a single valid removal in a 30-second window. Added/first-seen prices are local session comparisons, not quotes. |
| 8 | Share the exact still-selectable variant; deleted, disabled or otherwise unavailable configurations do not silently map to another variant. |
| 9–12 | Configure the same approved pickup pilot for new Stripe-paid orders. Buyer and seller confirm an exact proposed time/location privately. A 24-hour overdue notice appears in-app on the next participant inbox check, without canceling the order. The buyer confirms receipt after agreement. One order timeline shares lifecycle milestones, not the private location. |
| 13–14 | Return requests include exact item/quantity and reason; optionally attach a private, re-encoded photo. Buyer support initialized from the order includes its server-verified identifier. |
| 15–16 | Explain variant blockers before draft publication, count total/reserved/free stock and show the last recorded verification when evidence exists. |
| 17 | Seller order queue includes pickup agreements, overdue pickup, and returns. |
| 18 | Founder catalog signals separate duplicate model codes, invalid photos, missing or stale stock verification. Missing evidence is never stamped as current. |
| 19 | Give the selected hero image priority; use smaller lazily fetched thumbnails where available. Verify the behavior under a cold throttled mobile sample. |
| 20 | Founder-only, read-only readiness panel separates current catalog state, installed pickup/return schema, real backup evidence, and role-journey checks. No payment controls. |

Migrations 137–138 are additive to the Stripe order schema, and are tested with synthetic checkout records and no real money. Main's provider remains disabled: the main public Stripe test payment does not create an order or send real notices. Only enable new-order features in an isolated Stripe sandbox or when the production order system is separately approved and brought online. Existing local history does not switch workflows. Migration 139 can be validated independently against the catalog schema. It adds stock-verification timestamps and scheduled draft validation; the application reports missing history and does not invent a date when this migration is unavailable. No public backup or deletion is part of this release.
