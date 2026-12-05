#!/usr/bin/env bash
# Read-only logical backup of the EasyShop application database, encrypted as it is written.
set -euo pipefail
umask 077

fail() { printf '%s\n' "$*" >&2; exit 1; }

[[ $# == 1 && ${ESHOP_BACKUP_APPROVED:-} == yes ]] ||
  fail 'Set ESHOP_BACKUP_APPROVED=yes and provide a new absolute .dump.age filename in a private folder.'
[[ $1 == /* && $1 == *.dump.age ]] || fail 'Use an absolute .dump.age destination.'
[[ ${ESHOP_AGE_RECIPIENT:-} =~ ^age1[0-9a-z]+$ ]] ||
  fail 'Set ESHOP_AGE_RECIPIENT to the recovery owner’s public age recipient (not a private key).'
[[ ${PGDATABASE:-} == postgres && -z ${PGSERVICE:-} && -z ${PGHOSTADDR:-} ]] ||
  fail 'Use the explicit, approved Supabase connection settings, not a service file or host override.'

project=vpkodmtdbosecblhyefr
if [[ ${PGHOST:-} == "db.$project.supabase.co" ]]; then
  [[ ${PGUSER:-} == postgres ]] || fail 'The direct connection needs the authorized project database owner.'
elif [[ ${PGHOST:-} =~ ^[a-z0-9.-]+\.pooler\.supabase\.com$ ]]; then
  [[ ${PGUSER:-} == "postgres.$project" && ${PGPORT:-5432} == 5432 ]] ||
    fail 'Use the EasyShop session pooler on port 5432 with its project-specific login.'
else
  fail 'Connection does not match the approved EasyShop Supabase project.'
fi
export PGSSLMODE=verify-full PGSSLROOTCERT="${PGSSLROOTCERT:-system}"
export PGCONNECT_TIMEOUT=15

for cmd in psql pg_dump age git mktemp stat sha256sum; do
  command -v "$cmd" >/dev/null || fail "Missing command: $cmd"
done
dir=$(cd -- "$(dirname -- "$1")" && pwd -P)
out=$dir/$(basename -- "$1")
[[ -O "$dir" && $(stat -c '%a' -- "$dir") == 700 ]] ||
  fail 'The output folder must be owned by you and have mode 700.'
if git -C "$dir" rev-parse --git-dir >/dev/null 2>&1; then
  fail 'Never store an EasyShop backup in a Git repository.'
fi
[[ ! -e $out && ! -L $out ]] || fail 'Backup filename already exists.'

verify_scope() {
  local scope
  scope=$(psql -XAtq --no-password --set ON_ERROR_STOP=1 -c "
    SELECT CASE WHEN to_regclass('shop.schema_migrations') IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM auth.users)
      AND NOT EXISTS (SELECT 1 FROM storage.objects)
      AND NOT EXISTS (SELECT 1 FROM shop.local_media WHERE content IS NULL)
    THEN 'shop-inline-only' ELSE 'wider-backup-required' END;")
  [[ $scope == shop-inline-only ]] ||
    fail 'Auth or external media data requires a wider archive; no backup was published.'
}

verify_scope
tmp=$(mktemp "$dir/.easyshop-encrypted.XXXXXXXX")
trap 'rm -f -- "$tmp"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
# pg_dump must be at least as new as the server. Keep ownership/ACLs; recreate
# and verify the referenced restricted roles with separate credentials on restore.
pg_dump --no-password --format=custom --schema=shop --lock-wait-timeout=5000 |
  age --encrypt --recipient "$ESHOP_AGE_RECIPIENT" > "$tmp"
[[ -s $tmp ]] || fail 'Encryption produced an empty archive.'
verify_scope
ln -T -- "$tmp" "$out"         # Atomic, fails rather than overwriting a file/symlink.
printf 'Encrypted application archive created. Isolated restore verification still required.\n'
sha256sum -- "$out"
