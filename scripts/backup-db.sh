#!/bin/sh
# Logical backup of the finMD database: custom-format dump, SHA-256, archive listing check and
# retention. Needs pg_dump/pg_restore of the same major version as the server (18).
#   DATABASE_URL=postgresql://... BACKUP_DIR=/var/backups/finmd BACKUP_KEEP=14 sh scripts/backup-db.sh
set -eu
: "${DATABASE_URL:?Set DATABASE_URL}"
dir="${BACKUP_DIR:-./backups}"
keep="${BACKUP_KEEP:-14}"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
file="$dir/finmd-$stamp.dump"
mkdir -p "$dir"
umask 077
pg_dump --format=custom --no-owner --dbname="$DATABASE_URL" --file="$file.partial"
# A dump that cannot be listed is not a backup.
pg_restore --list "$file.partial" > /dev/null
mv "$file.partial" "$file"
( cd "$dir" && sha256sum "finmd-$stamp.dump" > "finmd-$stamp.dump.sha256" )
# Keep the newest $keep archives together with their checksums.
ls -1 "$dir"/finmd-*.dump 2>/dev/null | sort -r | tail -n +"$((keep + 1))" | while read -r old; do
  rm -f "$old" "$old.sha256"
done
echo "Backup written: $file"
