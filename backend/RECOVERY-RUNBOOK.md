# EasyShop recovery and incident runbook

## Backup inventory and ownership

| What | Preserve and verify |
| --- | --- |
| Supabase PostgreSQL | Recovery point for application schema/data (`shop`), migration records, sequences, constraints, policies, functions and grants. Preserve a safe recipe for recreating the restricted application role and use new credentials in the restore environment rather than copying platform roles or logging secrets. |
| Uploaded media | `shop.local_media` holds either inline PNG bytes or metadata about external objects. Archive configured private object providers **separately** (Supabase storage/edge or Vercel Blob, whichever actually contains referenced objects); saving the database alone will not preserve those bytes. Preserve original and recorded thumbnail variants, their original keys, byte lengths and SHA-256 checksums in an encrypted, access-restricted archive. An old/current provider setting does not prove which provider hosts each object; investigate rows without provider metadata using the deployed adapter's read routing. |
| Deployment | Record Vercel project and production alias, current and previous compatible deployment IDs/SHAs, runtime settings and config names, migration order and static assets at their Git SHA. Keep credential values in the authorized vault, not in this runbook, logs or backup manifests. |

Production backup coverage, retention, object quota/headroom, provider-plan capabilities and measured RPO/RTO are **not verified** here. Ownership: project owner appoints the release operator and incident primary/backup before a production drill. Record the verified latest recoverable point (RPO), time from incident decision to usable service (RTO), authorized recovery access and restore rehearsal date in the private operations record. Do not purchase or activate any plan as part of this runbook.

## Isolated restore rehearsal

1. Obtain approved restore access, encrypted database backup and corresponding object archive. Record timestamps and scope. If these cannot be obtained, use only synthetic fixtures and record that hosted coverage is still unverified.
2. Restore to a new disposable instance and private scratch bucket(s) with separate credentials. Block checkout providers, outgoing mail/webhooks, fulfillment and public traffic. Validate secrets/targets before every step. Never restore over production during a drill; use a compatible recovery environment and remove scratch data after the agreed retention period.
3. At the same recovery point, compare migration IDs, category/product/order/chat/media counts, role and application grants, policy behavior and both original/thumbnail coverage. Compare external file digests with the restricted archive manifest; check representative renders for categories, products, banners and brands. Missing original objects fail the drill. Missing expected thumbnails fail unless an approved reconciliation explicitly documents regeneration. Counts alone do not prove role correctness, data integrity or object availability. Recheck buyer/seller/founder and guest access with synthetic users in the isolated restore. Keep any archive manifests with object keys private.
4. Save **aggregate-only** results, elapsed recovery time, expected recovery window, discrepancies and sign-off; do not attach rows, identities, image bytes, private chat text or credentials. Verify the isolated app starts against the restored schema before removing rehearsal resources.

To compare counts from two **disposable local** restore fixtures, run `ESHOP_RESTORE_DISPOSABLE=yes RESTORE_SOURCE_URL=… RESTORE_TARGET_URL=… node scripts/restore-verify.mjs` (credentials via the shell environment, not literal command history; a loopback tunnel to hosted data is not allowed). This helper verifies only database counts, migration IDs as a digest, and media metadata aggregates; it does not restore data, inspect roles/policies, compare records, or check any object provider.

### Automated logical test on every candidate

The public release workflow builds synthetic data in its disposable PostgreSQL service, streams a native `pg_dump` of the application schema into an `age`-encrypted archive, decrypts directly into a new database, and checks row fingerprints, roles, policies, constraints, sequences, and buyer/seller/founder visibility of a two-store checkout including a refund. It also decodes a restored product PNG, compares its bytes to the source by hash, and checks that the buyer, seller, and founder can read a recovered shared order without any access for outsiders or a provider call. The disposable encryption identity, encrypted file and target database are discarded; no artifact upload or production connection is allowed. Existing fixture application roles must be present in that disposable cluster. This is separate from backing up and restoring hosted user data, platform credentials, or object storage.

## Release rollback and incident response

- **Triage:** record timing, deployment ID/SHA, migration IDs, affected flows and error codes in the private incident record. Do not paste login credentials, billing inputs or customer messages. Assign an incident owner and freeze other releases/migrations. Secure private backups before any recovery attempt.
- **Prevent new exposure:** keep live payment credentials disabled. If new demo checkout is broken, block only order creation/finalization through a verified server-side flag/rule if available, or roll forward a guard for those endpoints; do not rely on hiding UI. Preserve existing orders, read-only order visibility and communication. If a real gateway is added later, pause new payment creation independently of signed webhook ingress/reconciliation so in-flight attempts can settle; never infer that disabling the frontend cancels payments.
- **Choose compatible recovery:** if schema stayed compatible, restore the production alias to the recorded known-good deployment and verify URL/SHA. If it did not, prefer a compatibility patch or reviewed forward migration. Rehearse any recovery SQL on the isolated copy. Only a separate, approved recovery plan should switch production to a restored instance; first reconcile newer orders, events, inventory deltas and media so customers are not silently lost. Never clear live tables or reseed the shop as a rollback.
- **Reopen:** smoke-test public reads, authentication denials, checkout and refund states in isolation and public customer read paths. Reconcile any active orders without replaying transactions blindly, verify alerts work, write down the impact and resolution, and notify the owner.

## Alert wiring and response targets

These are proposed initial thresholds, **not configured production alerts**. Adjust against observed baselines and verify every alert by deliberate synthetic notification. The project owner appoints a named primary and backup, chooses a private channel, and confirms acknowledgement or escalation.

| Alert | Initial trigger and response |
| --- | --- |
| API/server errors | Public probe fails twice in 5 minutes or server 5xx exceeds 2% with at least 50 requests in 10 minutes. Check the latest release and dependency availability; roll back only if compatible. |
| Checkout/payment delay | Demo checkout synthetic fails twice in 5 minutes (isolated fixture); for an approved live gateway later, alert if a payment is unreconciled for 15 minutes. Pause new checkout if needed; check authoritative status before retrying. |
| Unsent orders | Approved dispatch deadline passes with no shipment/pickup event. Flag to seller/ops, not as paid or shipped; escalate repeat failures. |
| Email failure | Once email is actually enabled, alert on repeated queue/provider failures or a backlog exceeding 15 minutes; do not log addresses or message contents. |
| Storage/database capacity | Warn at 75% of each confirmed quota, urgent at 90%; check upload backlog and object archive coverage, not just SQL usage. Do not delete media automatically. |
| Backup/restore | Alert on missed scheduled backup, restore comparison failure or an archive older than the agreed RPO; treat coverage as unverified until revalidated. |

## EasyShop hosted export without a plan upgrade

Use a private operator computer with PostgreSQL 17 or newer client tools, `age`,
and a recovery key held by the project owner. The operator needs the approved
project database-owner connection and a private destination outside any Git
checkout. Use the Supabase session pooler (not the transaction pooler) if a
direct connection is unavailable, an appropriately protected password file, and
verified TLS. Do not copy connection secrets or an age identity into chat, GitHub,
CI, public drives, or release environments.

For this project, the read-only export command is
`ESHOP_BACKUP_APPROVED=yes bash scripts/backup-easyshop-private.sh /absolute/private-dir/easyshop-YYYY-MM-DD.dump.age`.
Supply the PostgreSQL settings and the public `ESHOP_AGE_RECIPIENT` in the
operator environment first. The helper does not upload the archive. It refuses to
produce a shop-only archive if managed Auth users or external media are found;
that case needs a separate Auth data and object-storage export. The `shop`
archive includes the application's own accounts, orders, chats, migration records,
and inline media. It does not contain project secrets or recreate hosted settings.
Supply those separately using the recovery inventory above.

The recovery owner should authenticate the checksum, use their private identity
to decrypt in isolation, verify the archive with `pg_restore --list`, then rehearse
a full restore to a non-production target as described above. An existing checksum
or a successful upload is not evidence that the owner can decrypt or restore.
