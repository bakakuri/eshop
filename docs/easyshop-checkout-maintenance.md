# Checkout maintenance: staged operator runbook

Apply migration 126 in the reviewed release, after 122–125. It adds indexes and
an **off by default** contact-retention policy; it creates no jobs, performs no
customer-data deletion, and does not change checkout or real-money behavior.
Confirm the migration's owner has access to the underlying private tables.
Neither the public nor founder app runtime can call the retention function or
read/write its policy or delivery table.

## Expired inventory holds

In a disposable/staging database first, confirm that calling
`SELECT shop.expire_local_checkout_inventory();` expires an abandoned physical
checkout and releases both product and variant reservations without a shopper
starting another quote. Confirm the now-available count in the catalog.
After rollout, the database operator can explicitly enable [Supabase Cron](https://supabase.com/docs/guides/cron/quickstart)
for this project if not already available, then schedule under a trusted
database role in the same project/DB:

```sql
SELECT cron.schedule('easyshop-physical-hold-expiry', '* * * * *',
  'SELECT shop.expire_local_checkout_inventory();');
```

Check recent successful runs in the Cron job history (not only that scheduling
was accepted). This reuses the bounded 25-orders-per-call function; the checkout
fallback remains in place. Monitor overdue counts against the pilot traffic and
investigate sustained backlogs before expanding. A dashboard/cache refresh may
still be needed to see the released units in a browser that already has the
catalog loaded. Deactivate the job if needed; do not reconcile reserved balances
with ad hoc updates.

## Delivered courier contacts

Leave retention **off** until the owner agrees on a period and its operational
and record-keeping requirements. Setting the policy alone does not register a
job; enabling the job alone with a null policy deletes nothing. After explicit
approval and a rehearsal on disposable data, the database operator enters the
approved integer in place of the named parameter (never choose a number
automatically):

```sql
UPDATE shop.local_checkout_contact_retention
SET retention_days = :approved_retention_days
WHERE singleton;
SELECT cron.schedule('easyshop-delivered-contact-retention', '15 3 * * *',
  'SELECT shop.purge_delivered_checkout_contacts();');
```

The retention function removes only the delivery contact payload (recipient,
street, phone, postal code) from up to 100 older **delivered physical courier**
orders per run, measured from the recorded delivery and the latest order
activity. Recent/pending/in-flight orders and those with open disputes or
pending returns are left intact. Order, financial, tracking, review, case and
event records remain; the policy does not alter separately supplied support
messages or backup retention. Cron history contains only status, not address
data. Check a controlled sample in staging and review aggregate counts only.

Set `retention_days=NULL` and deactivate the job to prevent further deletion.
Already-removed contacts are not recovered by disabling the job; retain them
only where separately justified and never in general job logs.

### Stripe and launch delivery checks

Before enabling delivered-contact retention on a Stripe-enabled database,
apply migration 136 after the Stripe schema. It adds provider dispute and
refund safeguards to the existing policy; it does not enable that policy.
Orders with active Stripe disputes or refunds are skipped. A recent provider
dispute or refund update restarts the safe window. If Stripe currently holds
the payment-attempt lock, the next run can retry without waiting on it.
Agree separately how long to hold data for cases yet to be filed, and on
retention of independent backups. Do not copy addresses to general logs.

Before the first order, verify the sample product's public courier quote
using the same city label as the store's configured rate:
`GET /api/v1/marketplace/delivery-quote?productId=...&country=GE&city=თბილისი`.
The checkout sends the `tbilisi` selector code and the backend maps it to
`თბილისი`; a direct public quote takes the actual city label. On the main
storefront on 5 December 2026, the iPhone listing returned a configured
₾10 courier rate and a 1–7 day window. This checks storefront configuration,
not that the courier or dispatch commitment is operational. Do not use the
sandbox's separate courier rate for real orders.

Without confirmed courier coverage, use an agreed pickup for the first
purchase. The Stripe checkout supports pickup at no delivery charge, does
not collect a street address for pickup, and asks the shop to confirm pickup
time/place. After payment the seller prepares the order, marks it ready for
pickup (without a tracking code), and the buyer can confirm collection.

## Pre-launch sign-off: delivery, returns, and data

Run `node backend/test/prelaunch-delivery-smoke.mjs` for pickup and courier
logic; add `--main-read-only` to check that the unconfirmed Tbilisi courier
option is not offered for the pilot listing and payment mode remains off.
Use `--main-read-only --expect-courier` only after a confirmed courier rate is
enabled. The public check performs two GETs and never records a checkout.

For the initial pickup pilot, retain the courier rate settings for later
confirmation, but leave that rate disabled for the pilot store. This does
not add pickup slots or publish a collection address; record the seller's
agreed point and availability before accepting the first pickup order.

| Item | Require before accepting real orders | Evidence for the isolated rehearsal |
| --- | --- | --- |
| Pickup | Confirm pickup point, hours, seller contact, and identity/handover rule for the pilot store. Use one agreed pickup before offering unconfirmed courier coverage. | Seller marks a paid fixture ready, buyer sees "ready for pickup" and confirms collection; tracking code and street address are not required. |
| Courier | Store confirms the carrier, supported destinations, actual GEL charge, cutoff, working-day estimate, and who resolves delays or loss. Owner checks quote against the agreement before making it available for ordering. | Checkout uses the store's configured rate; unsupported cities fail closed, paid-order rates and estimates do not change with later edits, seller records tracking, and buyer confirms receipt. |
| Returns | Agree and review the published request window, eligible items, return channel/address, return shipping responsibilities, and the person who receives and inspects items. Do not invent dates, carrier terms, or legal copy. | Buyer requests a result for a specific line and quantity; founder approves or rejects. A provider refund remains pending until verified by Stripe. A failed or duplicate callback does not close a return or add a second ledger entry. A sent item is restocked only after receipt and inspection. |
| Delivery contacts | Owner approves days after delivery/latest relevant activity, how to handle newly filed or open cases, backup retention with the data owner, and who checks the job. | Purge remains off by default. Stage a synthetic recent and aged delivery, an open dispute, and a pending refund. Verify only eligible contact payloads are removed, while tracking, amounts, and events remain. |

No public test orders, real pickups, courier bookings, or refunds are needed
for these checks. Don't describe any setting as a confirmed business
commitment until the store/owner has verified it. This is a technical
launch checklist and not a customer-facing returns or privacy policy.
