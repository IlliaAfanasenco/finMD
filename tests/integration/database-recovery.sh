#!/bin/sh
set -eu

compose() {
  docker compose -p finmd-phase11-verify --env-file "${FINMD_COMPOSE_ENV_FILE:-.env}" "$@"
}

counts() {
  compose exec -T postgres psql -U finmd -d "$1" -At -v ON_ERROR_STOP=1 <<'SQL'
SELECT count(*) FROM companies;
SELECT count(*) FROM company_registrations;
SELECT count(*) FROM role_assignments;
SELECT count(*) FROM registration_access;
SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL;
SQL
}

# Compare against the migration set shipped with this checkout.
set -- prisma/migrations/*/migration.sql
migration_count=$#
before=$(counts finmd_dev)
if [ "$before" != "$(printf '3\n4\n6\n2\n%s' "$migration_count")" ]; then
  printf '%s\n' 'Prepare the dedicated finmd-phase11-verify project with all tracked migrations and the demo seed.' >&2
  exit 1
fi

compose restart postgres
compose up -d --wait
test "$before" = "$(counts finmd_dev)"
printf '%s\n' 'Seed rows and migration history survived the PostgreSQL restart.'

umask 077
backup_dir=$(mktemp -d "${TMPDIR:-/tmp}/finmd-recovery.XXXXXXXX")
restore_db="finmd_restore_$(date +%s)_$$"
backup="$backup_dir/finmd.dump"
compose exec -T postgres pg_dump -U finmd -Fc finmd_dev > "$backup"
shasum -a 256 "$backup" > "$backup.sha256"
shasum -a 256 -c "$backup.sha256"
compose exec -T postgres pg_restore --list < "$backup" > "$backup.list"

compose exec -T postgres createdb -U finmd -T template0 "$restore_db"
compose exec -T postgres pg_restore -U finmd -d "$restore_db" --single-transaction --exit-on-error --no-owner --no-acl < "$backup"
test "$before" = "$(counts "$restore_db")"
compose exec -T postgres pg_amcheck -U finmd -d "$restore_db" --install-missing
printf 'Verified separate restore %s from %s\n' "$restore_db" "$backup"
