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
