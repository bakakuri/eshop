#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
umask 077
for cmd in node npm initdb pg_ctl psql createdb; do command -v "$cmd" >/dev/null || { echo "Install: pkg install nodejs postgresql"; exit 1; }; done
DBDIR="$HOME/.eshop-postgres-v40"
DBPORT=55432
ENVFILE=backend/.env.local
if [ ! -f "$DBDIR/PG_VERSION" ]; then
  if [ -e "$ENVFILE" ]; then echo "Existing configuration without database; refusing automatic overwrite"; exit 1; fi
  PASS="$(node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))")"
  PWFILE="$(mktemp)"
  trap 'rm -f "$PWFILE"' EXIT
  printf '%s\n' "$PASS" > "$PWFILE"
  initdb -D "$DBDIR" -U shopeasy -A scram-sha-256 --pwfile="$PWFILE"
  printf 'DATABASE_URL=postgresql://shopeasy:%s@127.0.0.1:%s/shopeasy\nPORT=8080\n' "$PASS" "$DBPORT" > "$ENVFILE"
  rm -f "$PWFILE"; trap - EXIT
fi
[ -f "$ENVFILE" ] || { echo "Missing backend/.env.local; restore your original credentials"; exit 1; }
if ! pg_ctl -D "$DBDIR" status >/dev/null 2>&1; then
  pg_ctl -D "$DBDIR" -l "$DBDIR/server.log" -o "-h 127.0.0.1 -p $DBPORT -k $DBDIR" -w start
fi
DATABASE_URL="$(sed -n 's/^DATABASE_URL=//p' "$ENVFILE")"
MAINT_URL="${DATABASE_URL%/shopeasy}/postgres"
if ! psql "$MAINT_URL" -Atqc "SELECT 1 FROM pg_database WHERE datname='shopeasy'" | grep -qx 1; then
  createdb --maintenance-db="$MAINT_URL" shopeasy
fi
(
 cd backend
 npm install --no-audit --no-fund
 node --env-file=.env.local src/migrate.mjs
 node --env-file=.env.local src/seed.mjs
 node --env-file=.env.local src/local-migrate.mjs
 node --env-file=.env.local src/seed-v40.mjs
)
exec node server.js
