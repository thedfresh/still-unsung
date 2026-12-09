#!/bin/bash
# Prove that a backup restores: download it from the Dropbox app folder, restore it into a
# scratch database, compare exact row counts with the live database, then drop the scratch
# database.
#
#   restore-check.sh <root> [folder/file]   e.g. hourly/prod-20261209T130000Z.dump
#
# With no file, it uses the newest copy in hourly/, then manual/. Run it on the server as the
# deploy user (it needs sudo to act as postgres). Before the data switch nobody edits prod, so
# the counts must match exactly. After the switch, run it on the newest copy while nobody edits.
set -euo pipefail
export PATH=/usr/local/bin:/usr/bin:/bin

ROOT="${1:?usage: restore-check.sh <root> [folder/file]}"
WANT="${2:-}"
REMOTE="dropbox:"
SCRATCH="still_unsung_restore_check"

set -a
# shellcheck disable=SC1091
. "$ROOT/env"
# shellcheck disable=SC1091
. "$ROOT/backup.env"
set +a
URL="${DATABASE_URL%%\?*}"
SCHEMA="$(sed -n 's/.*[?&]schema=\([^&]*\).*/\1/p' <<< "$DATABASE_URL")"
SCHEMA="${SCHEMA:-public}"

if [ -z "$WANT" ]; then
  for folder in hourly manual; do
    f="$(rclone -q lsf --files-only "$REMOTE$folder/" 2>/dev/null | grep -E '^prod-.*\.dump$' | sort | tail -n 1 || true)"
    if [ -n "$f" ]; then WANT="$folder/$f"; break; fi
  done
fi
[ -n "$WANT" ] || { echo "error: no backup found in hourly/ or manual/"; exit 1; }

TMP="$(mktemp -d)"
cleanup() {
  rm -rf "$TMP"
  sudo -u postgres dropdb --if-exists "$SCRATCH"
}
trap cleanup EXIT

echo "Downloading $WANT"
rclone -q copyto "$REMOTE$WANT" "$TMP/backup.dump"

echo "Restoring into the scratch database $SCRATCH"
sudo -u postgres dropdb --if-exists "$SCRATCH"
sudo -u postgres createdb "$SCRATCH"
# The deploy user reads the file and writes the outputs; postgres only runs the tools.
# shellcheck disable=SC2024
sudo -u postgres pg_restore --no-owner --no-privileges --exit-on-error --dbname="$SCRATCH" < "$TMP/backup.dump"

# Exact counts for every table in the live database, then the same in the scratch copy.
COUNT_SQL="SELECT format('SELECT %L, count(*) FROM %I.%I;', table_name, table_schema, table_name)
  FROM information_schema.tables
  WHERE table_schema = '$SCHEMA' AND table_type = 'BASE TABLE' ORDER BY table_name"
counts() { psql "$1" -At -F ' ' -c "$COUNT_SQL" | psql "$1" -At -F ' ' -f -; }
counts "$URL" > "$TMP/live.txt"
# shellcheck disable=SC2024
sudo -u postgres psql -d "$SCRATCH" -At -c "$COUNT_SQL" \
  | sudo -u postgres psql -d "$SCRATCH" -At -F ' ' -f - > "$TMP/restored.txt"

LIVE_TABLES="$(wc -l < "$TMP/live.txt")"
ROWS="$(awk '{ s += $2 } END { print s + 0 }' "$TMP/live.txt")"
if diff "$TMP/live.txt" "$TMP/restored.txt" > "$TMP/diff.txt"; then
  echo "OK: $LIVE_TABLES tables and $ROWS rows match between $WANT and the live database"
else
  echo "MISMATCH between $WANT and the live database (table, count; < live, > restored):"
  cat "$TMP/diff.txt"
  exit 1
fi
