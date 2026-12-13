#!/bin/bash
# The redirects write the deploy user's own log, as meant (SC2024); one redirect per step (SC2129).
# shellcheck disable=SC2024,SC2129
# Staging deploy and data refresh (HSA-430). Installed on the droplet as /srv/staging/refresh.sh.
#
#   refresh.sh                     code (the head of main), then fresh prod data
#   refresh.sh data [folder/file]  fresh prod data only; staging keeps its code (a rehearsal)
#   GitHub (the staging key's forced command): SSH_ORIGINAL_COMMAND="refresh <commit>"
#                                  code at that commit, then fresh prod data
#
# Staging's data comes from prod (still-unsung-private docs/source-of-truth-switch.md, D7):
#   1. build the code into the copy of the app that is not live (app-a or app-b);
#   2. download the newest prod backup (hourly/ or manual/) from the Dropbox app folder;
#   3. restore it into a new database, still_unsung_staging_next;
#   4. check that every table holds as many rows as the backup file;
#   5. run the migrations of the code that will be live;
#   6. clear the source-of-truth marker (HSA-429), delete prod's sign-ins and agent keys,
#      and bring back staging's own sign-ins, matched by email;
#   7. stop the app, swap the databases (the old one stays as still_unsung_staging_prev),
#      switch to the new copy of the app and start it again.
# A failure before step 7 leaves staging as it was. Staging edits are lost at each refresh.
#
# Secrets come only from the env files: /srv/staging/env (the staging database) and
# /srv/prod/backup.env (the Dropbox settings). Never from /srv/prod/env.
# A GitHub run shows this output in public: it prints only names, counts and results. Error
# details go to the private log /srv/staging/state/refresh.log.
set -euo pipefail

STAGING=/srv/staging
STATE="$STAGING/state"
LOG="$STATE/refresh.log"
LINK="$STAGING/app"
DB_NAME=still_unsung_staging
NEXT_NAME=${DB_NAME}_next
PREV_NAME=${DB_NAME}_prev
REMOTE="dropbox:"
SIGN_IN_TABLES="users accounts sessions authenticators agent_tokens"

install -d -m 700 "$STATE"
# The log holds the last run only (an npm build writes a lot); the run before is refresh.log.1.
[ -f "$LOG" ] && mv -f "$LOG" "$LOG.1"
log() { echo "$(date -u +%FT%TZ) $*" >> "$LOG"; }
fail() { echo "error: $* (details: $LOG on the server)"; log "FAILED: $*"; exit 1; }
trap 'fail "the refresh stopped at line $LINENO"' ERR

# One heavy job at a time on this server: the lock is shared with new prod releases (HSA-145).
exec 9>/run/lock/still-unsung-heavy.lock
flock -w 1800 9 || { echo "error: another heavy job holds the lock"; exit 1; }

# What to do. By hand: the head of main, or "data". From GitHub: "refresh <full commit id>".
MODE=deploy
COMMIT=origin/main
WANT=""
if [ -n "${SSH_ORIGINAL_COMMAND:-}" ]; then
  read -r ACTION SHA EXTRA <<< "$SSH_ORIGINAL_COMMAND"
  if [ "$ACTION" != refresh ] || ! [[ "${SHA:-}" =~ ^[0-9a-f]{40}$ ]] || [ -n "${EXTRA:-}" ]; then
    echo "error: the only allowed command is: refresh <full commit id>"; exit 1
  fi
  COMMIT=$SHA
elif [ "${1:-}" = data ]; then
  MODE=data
  WANT="${2:-}"
elif [ -n "${1:-}" ]; then
  echo "usage: refresh.sh [data [folder/file]]"; exit 1
fi
log "start: mode $MODE, commit $COMMIT"

# Secrets from the env files only.
set -a
# shellcheck disable=SC1091
. "$STAGING/env"
# shellcheck disable=SC1091
. /srv/prod/backup.env
set +a
URL="${DATABASE_URL%%\?*}"
[ "${URL##*/}" = "$DB_NAME" ] || fail "DATABASE_URL in $STAGING/env must name $DB_NAME"
NEXT_URL="${URL%/*}/$NEXT_NAME"
[[ "$NEXT_URL" == *_staging_next ]] || fail "refusing a target that is not a staging database"

# 1. Code. In data mode the live copy stays and gives the migrations.
LIVE=$(readlink -f "$LINK")
case "$LIVE" in
  "$STAGING/app-a") OTHER="$STAGING/app-b" ;;
  "$STAGING/app-b") OTHER="$STAGING/app-a" ;;
  *) fail "$LINK should link to app-a or app-b, not $LIVE" ;;
esac
if [ "$MODE" = data ]; then APP=$LIVE; else APP=$OTHER; fi
if [ "$MODE" = deploy ]; then
  echo "Building $(basename "$APP") (live is $(basename "$LIVE"))"
  cd "$APP"
  { git fetch -q origin && git checkout -q main && git reset -q --hard "$COMMIT"; } >> "$LOG" 2>&1
  npm ci --no-audit --no-fund --silent >> "$LOG" 2>&1
  npx prisma generate >> "$LOG" 2>&1
  # Pages read the database at request time (no "use cache"), so the build needs no data.
  NODE_OPTIONS=--max-old-space-size=1536 npm run -s build >> "$LOG" 2>&1
  echo "built $(git -C "$APP" log --oneline -1 | cut -c1-80)"
fi

# 2. The backup: a named one, or the newest in hourly/ and manual/ (by the time in its name).
TMP="$(mktemp -d "$STATE/refresh.XXXXXX")"
SWAPPING=0
cleanup() {
  rm -rf "$TMP"
  # Never during the swap: there the new database may already be staging's only copy.
  [ "$SWAPPING" = 1 ] || sudo -u postgres dropdb --if-exists "$NEXT_NAME" >> "$LOG" 2>&1 || true
}
trap cleanup EXIT
if [ -z "$WANT" ]; then
  WANT="$(for folder in hourly manual; do
      rclone -q lsf --files-only "$REMOTE$folder/" 2>> "$LOG" \
        | grep -E '^prod-[0-9]{8}T[0-9]{6}Z\.dump$' | sed "s|^|$folder/|" || true
    done | sort -t/ -k2 | tail -n 1)"
fi
[ -n "$WANT" ] || fail "no prod backup found in hourly/ or manual/"
echo "Downloading $WANT"
rclone -q copyto "$REMOTE$WANT" "$TMP/backup.dump" 2>> "$LOG"

# 3. Restore into a new database, as the staging role, so it owns everything.
sudo -u postgres dropdb --if-exists "$NEXT_NAME" >> "$LOG" 2>&1
sudo -u postgres createdb -O still_unsung "$NEXT_NAME" >> "$LOG" 2>&1
pg_restore --no-owner --no-privileges --exit-on-error --dbname="$NEXT_URL" "$TMP/backup.dump" >> "$LOG" 2>&1 \
  || fail "the backup did not restore"

# 4. Rows in the backup file (one line per row in each COPY block) against rows restored.
pg_restore --data-only --file=- "$TMP/backup.dump" 2>> "$LOG" | awk '
  /^COPY / { t = $2; sub(/^public\./, "", t); gsub(/"/, "", t); n = 0; inside = 1; next }
  inside && /^\\\.$/ { print t, n; inside = 0; next }
  inside { n++ }' | sort > "$TMP/file.txt"
COUNT_SQL="SELECT format('SELECT %L, count(*) FROM public.%I;', table_name, table_name)
  FROM information_schema.tables
  WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name"
counts() { psql "$1" -At -c "$COUNT_SQL" | psql "$1" -At -F ' ' -f - | sort; }
counts "$NEXT_URL" > "$TMP/restored.txt"
# Tables with no rows have no COPY block worth a line: compare only tables with rows.
awk '$2 > 0' "$TMP/file.txt" > "$TMP/file-rows.txt"
awk '$2 > 0' "$TMP/restored.txt" > "$TMP/restored-rows.txt"
TABLES="$(wc -l < "$TMP/restored.txt" | tr -d ' ')"
ROWS="$(awk '{ s += $2 } END { print s + 0 }' "$TMP/restored.txt")"
if ! diff "$TMP/file-rows.txt" "$TMP/restored-rows.txt" > "$TMP/diff.txt"; then
  echo "MISMATCH between the backup file and the restored copy (table, rows; < file, > restored):"
  cat "$TMP/diff.txt"
  fail "row counts differ from the backup"
fi
echo "restored: $TABLES tables, $ROWS rows, the same as the backup"

# 5. The migrations of the code that will be live (main's, or the live copy's in data mode).
(cd "$APP" && DATABASE_URL="$NEXT_URL" npx prisma migrate deploy) >> "$LOG" 2>&1 \
  || fail "the migrations failed on the restored copy"

# 6. Sign-ins. Copy staging's own aside, carry them to the new database, then replace prod's.
psql "$URL" -q -v ON_ERROR_STOP=1 >> "$LOG" 2>&1 <<'SQL' || fail "staging's sign-ins could not be saved"
DROP SCHEMA IF EXISTS keep_auth CASCADE;
CREATE SCHEMA keep_auth;
CREATE TABLE keep_auth.users AS SELECT * FROM public.users;
CREATE TABLE keep_auth.accounts AS SELECT * FROM public.accounts;
CREATE TABLE keep_auth.sessions AS SELECT * FROM public.sessions;
CREATE TABLE keep_auth.authenticators AS SELECT * FROM public.authenticators;
CREATE TABLE keep_auth.agent_tokens AS SELECT * FROM public.agent_tokens;
SQL
pg_dump --no-owner --no-privileges --schema=keep_auth "$URL" 2>> "$LOG" \
  | psql "$NEXT_URL" -q -v ON_ERROR_STOP=1 >> "$LOG" 2>&1 || fail "staging's sign-ins could not be copied"
psql "$URL" -q -c 'DROP SCHEMA keep_auth CASCADE' >> "$LOG" 2>&1 || true

# One transaction: on any error nothing changes and the refresh stops before the swap.
# Prod's users stay (edits and drafts point at them); their ways to sign in go.
psql "$NEXT_URL" -q -v ON_ERROR_STOP=1 >> "$LOG" 2>&1 <<'SQL' || fail "the sign-ins could not be replaced"
BEGIN;
DELETE FROM public.source_of_truth_marker;
DELETE FROM public.sessions;
DELETE FROM public.verification_tokens;
DELETE FROM public.agent_tokens;
DELETE FROM public.authenticators;
DELETE FROM public.accounts;
-- Each kept row moves to the prod user with the same email; a staging-only user comes back
-- with its own ID.
CREATE TEMP TABLE id_map AS
  SELECT k.id AS old_id, COALESCE(n.id, k.id) AS new_id
  FROM keep_auth.users k LEFT JOIN public.users n ON lower(n.email) = lower(k.email);
INSERT INTO public.users SELECT k.* FROM keep_auth.users k
  WHERE NOT EXISTS (SELECT 1 FROM public.users n WHERE lower(n.email) = lower(k.email));
UPDATE keep_auth.accounts t SET "userId" = m.new_id FROM id_map m WHERE t."userId" = m.old_id;
UPDATE keep_auth.sessions t SET "userId" = m.new_id FROM id_map m WHERE t."userId" = m.old_id;
UPDATE keep_auth.authenticators t SET "userId" = m.new_id FROM id_map m WHERE t."userId" = m.old_id;
UPDATE keep_auth.agent_tokens t SET "userId" = m.new_id FROM id_map m WHERE t."userId" = m.old_id;
INSERT INTO public.accounts SELECT * FROM keep_auth.accounts;
INSERT INTO public.sessions SELECT * FROM keep_auth.sessions;
INSERT INTO public.authenticators SELECT * FROM keep_auth.authenticators;
INSERT INTO public.agent_tokens SELECT * FROM keep_auth.agent_tokens;
SELECT setval(pg_get_serial_sequence('public.agent_tokens', 'id'),
              GREATEST((SELECT max(id) FROM public.agent_tokens), 1));
-- Every sign-in row on the copy is now one of staging's own, and the marker is gone.
DO $$
BEGIN
  IF (SELECT count(*) FROM public.sessions) <> (SELECT count(*) FROM keep_auth.sessions)
     OR (SELECT count(*) FROM public.agent_tokens) <> (SELECT count(*) FROM keep_auth.agent_tokens)
     OR (SELECT count(*) FROM public.accounts) <> (SELECT count(*) FROM keep_auth.accounts)
     OR (SELECT count(*) FROM public.authenticators) <> (SELECT count(*) FROM keep_auth.authenticators)
     OR EXISTS (SELECT 1 FROM public.source_of_truth_marker) THEN
    RAISE EXCEPTION 'sign-in check failed';
  END IF;
END $$;
DROP SCHEMA keep_auth CASCADE;
COMMIT;
SQL
q() { psql "$NEXT_URL" -Atc "$1"; }
echo "sign-ins: $(q 'select count(*) from authenticators') passkeys, $(q 'select count(*) from accounts') Google links, $(q 'select count(*) from agent_tokens') agent keys (all staging's own); marker cleared"

# 7. The swap: a few seconds with the app stopped.
SWAPPING=1
pm2 stop staging >> "$LOG" 2>&1
sudo -u postgres psql -q -v ON_ERROR_STOP=1 >> "$LOG" 2>&1 <<SQL || { pm2 start staging >> "$LOG" 2>&1; fail "the databases could not be swapped. Check them before the next refresh: see docs/runbooks/new-droplet.md"; }
SELECT pg_terminate_backend(pid) FROM pg_stat_activity
  WHERE datname IN ('$DB_NAME', '$NEXT_NAME') AND pid <> pg_backend_pid();
DROP DATABASE IF EXISTS $PREV_NAME;
ALTER DATABASE $DB_NAME RENAME TO $PREV_NAME;
ALTER DATABASE $NEXT_NAME RENAME TO $DB_NAME;
SQL
if [ "$APP" != "$LIVE" ]; then ln -sfn "$APP" "$LINK.new" && mv -T "$LINK.new" "$LINK"; fi
pm2 start staging >> "$LOG" 2>&1
sleep 5
curl -fs -o /dev/null http://127.0.0.1:3001/ \
  || fail "staging does not answer after the swap. Roll back: see docs/runbooks/new-droplet.md"
log "OK: $WANT, $TABLES tables, $ROWS rows, $(basename "$APP")"
echo "staging is up ($(basename "$APP"), $(git -C "$APP" log --oneline -1 | cut -c1-80)), data from $WANT"
