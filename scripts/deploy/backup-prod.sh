#!/bin/bash
# Back up the prod database to the Dropbox app folder.
#
#   backup-prod.sh <root> [hourly|manual]
#
#   hourly   cron runs this every hour. Kept 2 days. The first copy of each UTC day is also
#            copied to daily/ and kept 30 days.
#   manual   the default: the release gate (ci-gate.sh) and a backup by hand before a bulk
#            change. Kept 90 days.
#
# After each checked upload it writes the time to <root>/state/last-backup (HSA-509). After a
# checked hourly upload it also tells Sentry, which emails the user when that message is late.
# Reads the database from <root>/env and the Dropbox settings (RCLONE_CONFIG_DROPBOX_*) from
# <root>/backup.env. Holds no secrets. A release run shows this output in public, so it prints
# only file names, sizes and results; error details go to <root>/state/backup.log.
set -euo pipefail
export PATH=/usr/local/bin:/usr/bin:/bin

ROOT="${1:?usage: backup-prod.sh <root> [hourly|manual]}"
KIND="${2:-manual}"
case "$KIND" in
  hourly) KEEP_DAYS=2 ;;
  manual) KEEP_DAYS=90 ;;
  *) echo "error: the kind of copy must be hourly or manual"; exit 1 ;;
esac
DAILY_KEEP_DAYS=30
REMOTE="dropbox:"
LOG="$ROOT/state/backup.log"

log() { echo "$(date -u +%FT%TZ) $KIND $*" | tee -a "$LOG"; }
trap 'log "FAILED at line $LINENO (details above in $LOG)"' ERR
# rclone's own messages go to the private log only.
rc() { rclone -q "$@" 2>>"$LOG"; }

# Tell Sentry that the hourly backup is good (HSA-509): the monitor "prod-backup" expects this
# message every hour. The address comes from SENTRY_DSN in <root>/env; with no key, nothing is
# sent. A fault here never fails the backup, and the message holds no data of the archive.
check_in() {
  [[ "${SENTRY_DSN:-}" =~ ^https://([0-9a-f]+)@([^/]+)/([0-9]+)$ ]] || return 0
  curl -fsS -m 10 --retry 2 -o /dev/null 2>>"$LOG" \
    "https://${BASH_REMATCH[2]}/api/${BASH_REMATCH[3]}/cron/prod-backup/${BASH_REMATCH[1]}/?status=ok&environment=${SENTRY_ENVIRONMENT:-production}" \
    || log "WARNING: the message to Sentry did not go out; the backup is good"
}

exec 9>/run/lock/still-unsung-backup.lock
flock -w 600 9 || { log "FAILED: another backup is still running"; exit 1; }

set -a
# shellcheck disable=SC1091
. "$ROOT/env"
# shellcheck disable=SC1091
. "$ROOT/backup.env"
set +a
# pg_dump does not read Prisma's "?schema=" option.
URL="${DATABASE_URL%%\?*}"

TMP="$(mktemp -d "$ROOT/state/backup.XXXXXX")"
trap 'rm -rf "$TMP"' EXIT

NAME="prod-$(date -u +%Y%m%dT%H%M%SZ).dump"
FILE="$TMP/$NAME"

# 1. Dump, and check the file before it leaves the server.
pg_dump --format=custom --no-password --dbname="$URL" --file="$FILE" 2>>"$LOG"
SIZE="$(stat -c %s "$FILE")"
[ "$SIZE" -gt 0 ]
TABLES="$(pg_restore --list "$FILE" 2>>"$LOG" | grep -c ' TABLE DATA ' || true)"
[ "$TABLES" -gt 0 ]

# 2. Upload, and check the size Dropbox reports.
rc copyto "$FILE" "$REMOTE$KIND/$NAME"
REMOTE_SIZE="$(rc size --json "$REMOTE$KIND/$NAME" | grep -o '"bytes":[0-9]*' | cut -d: -f2)"
[ "$REMOTE_SIZE" = "$SIZE" ]
log "OK $KIND/$NAME, $SIZE bytes, $TABLES tables"

# The time of this checked upload, for the health endpoint (BACKUP_STAMP_FILE) and the
# "Backup watch" workflow (HSA-509). Written whole, so a reader never sees half a line.
STAMP="$ROOT/state/last-backup"
date -u +%FT%TZ > "$STAMP.tmp"
mv -f "$STAMP.tmp" "$STAMP"
[ "$KIND" != hourly ] || check_in

# 3. Keep the first hourly copy of each UTC day as the daily copy.
if [ "$KIND" = hourly ]; then
  TODAY="$(date -u +%Y%m%d)"
  DAILY="$(rclone -q lsf --files-only "${REMOTE}daily/" 2>/dev/null || true)"
  if ! grep -q "^prod-$TODAY" <<< "$DAILY"; then
    rc copyto "$REMOTE$KIND/$NAME" "${REMOTE}daily/$NAME"
    log "OK daily/$NAME"
  fi
fi

# 4. Delete copies past their time, by the date in the name. Only after a checked upload,
#    and never the newest copy in a folder.
prune() {
  local folder="$1" days="$2" cutoff files newest f stamp gone=0
  cutoff="$(date -u -d "-$days days" +%Y%m%dT%H%M%SZ)"
  files="$(rclone -q lsf --files-only "$REMOTE$folder/" 2>/dev/null \
    | grep -E '^prod-[0-9]{8}T[0-9]{6}Z\.dump$' | sort || true)"
  [ -n "$files" ] || return 0
  newest="$(tail -n 1 <<< "$files")"
  while read -r f; do
    stamp="${f#prod-}"
    stamp="${stamp%.dump}"
    if [[ "$stamp" < "$cutoff" && "$f" != "$newest" ]]; then
      rc deletefile "$REMOTE$folder/$f"
      gone=$((gone + 1))
    fi
  done <<< "$files"
  [ "$gone" -eq 0 ] || log "deleted $gone copies older than $days days from $folder/"
}
prune "$KIND" "$KEEP_DAYS"
[ "$KIND" != hourly ] || prune daily "$DAILY_KEEP_DAYS"
