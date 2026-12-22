#!/bin/sh
# Restores a backup into a scratch database and compares key table counts with the source.
# Run it regularly: a backup that was never restored is only a hope.
#   SOURCE_URL=postgresql://.../finmd ADMIN_URL=postgresql://.../postgres sh scripts/restore-check.sh backups/finmd-XXXX.dump
set -eu
dump="${1:?Usage: restore-check.sh <dump file>}"
: "${SOURCE_URL:?Set SOURCE_URL (database the dump came from)}"
: "${ADMIN_URL:?Set ADMIN_URL (a role that may create databases)}"
( cd "$(dirname "$dump")" && sha256sum -c "$(basename "$dump").sha256" )
scratch="finmd_restore_check_$(date -u +%s)"
# ADMIN_URL must point at the "postgres" database; the scratch database replaces that name.
case "$ADMIN_URL" in */postgres*) ;; *) echo "ADMIN_URL must end with /postgres" >&2; exit 1 ;; esac
target="${ADMIN_URL%/postgres*}/$scratch${ADMIN_URL#*/postgres}"
psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -c "CREATE DATABASE $scratch"
trap 'psql "$ADMIN_URL" -c "DROP DATABASE IF EXISTS $scratch" >/dev/null' EXIT
pg_restore --no-owner --exit-on-error --dbname="$target" "$dump"
for table in companies financial_transactions transaction_entries invoices documents; do
  a="$(psql "$SOURCE_URL" -At -c "SELECT count(*) FROM $table")"
  b="$(psql "$target" -At -c "SELECT count(*) FROM $table")"
  echo "$table source=$a restored=$b"
  # The source may have received new rows since the dump, never fewer.
  [ "$b" -le "$a" ] || { echo "Restored database has more rows than the source: $table" >&2; exit 1; }
done
echo "Restore check passed."
