#!/usr/bin/env bash
# Exercises the wrapper with synthetic subprocesses; never connects to a database.
set -euo pipefail
umask 077
script=$(cd -- "$(dirname -- "$0")" && pwd -P)/backup-easyshop-private.sh
root=$(mktemp -d)
trap 'rm -rf -- "$root"' EXIT
mkdir "$root/bin" "$root/out" "$root/repo"
cat > "$root/bin/psql" <<'STUB'
#!/usr/bin/env bash
[[ $PGSSLMODE == verify-full ]] || exit 11
printf '%s\n' "${TEST_SCOPE:-shop-inline-only}"
STUB
cat > "$root/bin/pg_dump" <<'STUB'
#!/usr/bin/env bash
[[ $PGSSLMODE == verify-full ]] || exit 12
printf '%s' 'synthetic-only'
exit "${TEST_DUMP_EXIT:-0}"
STUB
cat > "$root/bin/age" <<'STUB'
#!/usr/bin/env bash
[[ $1 == --encrypt && $2 == --recipient && $3 == age1test ]] || exit 13
printf 'wrapped:'
cat
exit "${TEST_AGE_EXIT:-0}"
STUB
chmod 700 "$root/bin/"*
export PATH="$root/bin:$PATH" ESHOP_BACKUP_APPROVED=yes ESHOP_AGE_RECIPIENT=age1test
export PGHOST=db.vpkodmtdbosecblhyefr.supabase.co PGDATABASE=postgres PGUSER=postgres
unset PGSERVICE PGHOSTADDR
expect_failure() {
  if "$@" >/dev/null 2>&1; then printf '%s\n' 'Expected a guarded invocation to fail' >&2; exit 1; fi
}
run_backup() { bash "$script" "$@"; }
run_backup "$root/out/good.dump.age" >/dev/null
[[ $(cat "$root/out/good.dump.age") == wrapped:synthetic-only ]]
[[ $(stat -c '%a' "$root/out/good.dump.age") == 600 ]]
expect_failure run_backup "$root/out/good.dump.age"
expect_failure env PGHOST=db.different.supabase.co bash "$script" "$root/out/wrong-host.dump.age"
expect_failure env ESHOP_AGE_RECIPIENT=AGE-SECRET-KEY-TEST bash "$script" "$root/out/private-key.dump.age"
expect_failure env TEST_SCOPE=wider-backup-required bash "$script" "$root/out/wrong-scope.dump.age"
expect_failure env TEST_DUMP_EXIT=23 bash "$script" "$root/out/dump-failed.dump.age"
expect_failure env TEST_AGE_EXIT=24 bash "$script" "$root/out/encrypt-failed.dump.age"
git init -q "$root/repo"
expect_failure run_backup "$root/repo/in-git.dump.age"
chmod 755 "$root/out"
expect_failure run_backup "$root/out/not-private.dump.age"
[[ $(find "$root/out" -maxdepth 1 -type f | wc -l) == 1 ]]
printf '%s\n' 'Guarded backup wrapper: all synthetic checks passed.'
