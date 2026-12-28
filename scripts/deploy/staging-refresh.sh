#!/bin/bash
# The redirects write the deploy user's own log, as meant (SC2024); one redirect per step (SC2129).
# shellcheck disable=SC2024,SC2129
# Staging deploy and data refresh (HSA-430). Installed on the droplet as /srv/staging/refresh.sh.
#
#   GitHub (the staging key's forced command): SSH_ORIGINAL_COMMAND="refresh <commit>" < release.tgz
#                                  the tested build of that commit, then fresh prod data
#   refresh.sh data [folder/file]  fresh prod data only; staging keeps its code (a rehearsal)
#
# The server never builds. New prod runs on it too, and a build there took all its memory and
# stopped prod from answering (2026-12-28). The build comes from GitHub, as for a release.
#
# Staging's data comes from prod (still-unsung-private docs/source-of-truth-switch.md, D7):
#   1. unpack the tested build into the copy of the app that is not live (app-a or app-b);
#   2. download the newest prod backup (hourly/ or manual/) from the Dropbox app folder;
#   3. restore it into a new database, still_unsung_staging_next;
#   4. check that every table holds as many rows as the backup file;
#   5. run the migrations of the code that will be live;
#   6. clear the source-of-truth marker (HSA-429), delete prod's sign-ins and agent keys,
#      and bring back staging's own sign-ins, matched by email;
#   7. stop the app, swap the databases (the old one stays as still_unsung_staging_prev),
#      switch to the new copy of the app and start it again, then the plain public server.
# A failure before the renames in step 7 leaves staging as it was. Staging edits are lost at each refresh.
#
# Secrets come only from the env files: /srv/staging/env (the staging database) and
# /srv/prod/backup.env (the Dropbox settings). Never from /srv/prod/env.
# A GitHub run shows this output in public: it prints only names, counts and results. Error
# details go to the private log /srv/staging/state/refresh.log.
set -Eeuo pipefail

STAGING=/srv/staging
STATE="$STAGING/state"
LOG="$STATE/refresh.log"
LINK="$STAGING/app"
DB_NAME=still_unsung_staging
NEXT_NAME=${DB_NAME}_next
PREV_NAME=${DB_NAME}_prev
REMOTE="dropbox:"

# One heavy job at a time on this server: the lock is shared with new prod releases (HSA-145).
# Every pm2 call closes it (9>&-), so a PM2 daemon started here never holds it.
exec 9>/run/lock/still-unsung-heavy.lock
flock -w 1800 9 || { echo "error: another heavy job holds the lock"; exit 1; }

install -d -m 700 "$STATE"
# The log holds the last run only (an npm build writes a lot); the run before is refresh.log.1.
if [ -f "$LOG" ]; then mv -f "$LOG" "$LOG.1"; fi
log() { echo "$(date -u +%FT%TZ) $*" >> "$LOG"; }
fail() { echo "error: $* (details: $LOG on the server)"; log "FAILED: $*"; exit 1; }
trap 'fail "the refresh stopped at line $LINENO"' ERR

# What to do. By hand: "data". From GitHub: "refresh <full commit id>", with the build on stdin.
MODE=deploy
COMMIT=""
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
else
  echo "usage: refresh.sh data [folder/file]. New code comes from GitHub only: Actions, Deploy."; exit 1
fi
log "start: mode $MODE, commit ${COMMIT:-none}"

TMP="$(mktemp -d "$STATE/refresh.XXXXXX")"
cleanup() {
  rm -rf "$TMP"
  # The swap renames both databases in one transaction, so a database still called _next is
  # never staging's only copy.
  sudo -u postgres dropdb --if-exists --force "$NEXT_NAME" >> "$LOG" 2>&1 || true
}
trap cleanup EXIT

# The whole build arrives before anything changes: a cut connection or a wrong file stops here.
if [ "$MODE" = deploy ]; then
  cat > "$TMP/release.tgz"
  tar -tzf "$TMP/release.tgz" > "$TMP/files.txt" 2>> "$LOG" || fail "no complete build arrived. Staging is unchanged"
  for needed in .next/BUILD_ID build/public-server/server.mjs package-lock.json prisma.config.ts; do
    grep -qx "$needed" "$TMP/files.txt" || fail "the build holds no $needed. Staging is unchanged"
  done
fi

# Secrets from the env files only. The Dropbox settings are read only for each rclone call, so
# npm never sees them.
set -a
# shellcheck disable=SC1091
. "$STAGING/env"
set +a
rc() (
  set -a
  # shellcheck disable=SC1091
  . /srv/prod/backup.env
  set +a
  # Time limits: no connection in 30 s, or no data for 60 s, fails the call. The outer
  # timeout (RC_LIMIT seconds, 120 by default) caps the whole call, retries included.
  timeout "${RC_LIMIT:-120}" rclone -q --contimeout 30s --timeout 60s "$@" 2>> "$LOG"
)
# The download limit. The backup is a few hundred MB: 10 minutes allows well under 1 MB/s.
DOWNLOAD_LIMIT=600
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
  echo "Unpacking the build of ${COMMIT:0:8} into $(basename "$APP") (live is $(basename "$LIVE"))"
  # $APP is app-a or app-b (the case above), and never the live one. It holds nothing of its own.
  rm -rf "${APP:?}"
  mkdir "$APP"
  tar -xzf "$TMP/release.tgz" -C "$APP"
  rm -f "$TMP/release.tgz"
  ln -s "$STAGING/env" "$APP/.env"
  # The health check and the error reports read it, as on prod (release.sh).
  printf '{"tag":"staging","commit":"%s"}\n' "$COMMIT" > "$APP/.release"
  cd "$APP"
  # Packages only, as for a release.
  npm ci --no-audit --no-fund --silent >> "$LOG" 2>&1
  echo "unpacked, packages installed"
fi

# 2. The backup: a named one, or the newest in hourly/ and manual/ (by the time in its name).
if [ -z "$WANT" ]; then
  LISTED=""
  for folder in hourly manual; do
    # A listing that fails or times out stops the refresh. An empty folder is fine.
    FILES="$(rc lsf --files-only "$REMOTE$folder/")" \
      || fail "step 2: listing $folder/ in Dropbox failed or timed out (limit 120 s). Staging is unchanged: run it again"
    LISTED+="$(grep -E '^prod-[0-9]{8}T[0-9]{6}Z\.dump$' <<< "$FILES" | sed "s|^|$folder/|" || true)"$'\n'
  done
  WANT="$(grep . <<< "$LISTED" | sort -t/ -k2 | tail -n 1 || true)"
fi
[ -n "$WANT" ] || fail "no prod backup found in hourly/ or manual/"
echo "Downloading $WANT"
# A time-out fails here, before any database change: staging stays as it was.
RC_LIMIT=$DOWNLOAD_LIMIT rc copyto "$REMOTE$WANT" "$TMP/backup.dump" \
  || fail "step 2: the download of $WANT from Dropbox failed or timed out (limit $((DOWNLOAD_LIMIT / 60)) min). Staging is unchanged: run it again"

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
CREATE TABLE keep_auth.accounts AS SELECT * FROM public.accounts;
CREATE TABLE keep_auth.sessions AS SELECT * FROM public.sessions;
CREATE TABLE keep_auth.authenticators AS SELECT * FROM public.authenticators;
CREATE TABLE keep_auth.agent_tokens AS SELECT * FROM public.agent_tokens;
-- Only the users who own a kept row: staging's other users are prod's, and come with the backup.
CREATE TABLE keep_auth.users AS SELECT * FROM public.users WHERE id IN (
  SELECT "userId" FROM keep_auth.accounts UNION SELECT "userId" FROM keep_auth.sessions
  UNION SELECT "userId" FROM keep_auth.authenticators UNION SELECT "userId" FROM keep_auth.agent_tokens);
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
-- Each kept row moves to the prod user with the same email, else the same ID. A user prod does
-- not have comes back as it was.
CREATE TEMP TABLE id_map AS
  SELECT k.id AS old_id,
         COALESCE((SELECT n.id FROM public.users n WHERE lower(n.email) = lower(k.email) ORDER BY n.id LIMIT 1),
                  (SELECT n.id FROM public.users n WHERE n.id = k.id), k.id) AS new_id,
         NOT EXISTS (SELECT 1 FROM public.users n
                     WHERE n.id = k.id OR lower(n.email) = lower(k.email)) AS is_new
  FROM keep_auth.users k;
DELETE FROM keep_auth.users k USING id_map m WHERE m.old_id = k.id AND NOT m.is_new;
UPDATE keep_auth.accounts t SET "userId" = m.new_id FROM id_map m WHERE t."userId" = m.old_id;
UPDATE keep_auth.sessions t SET "userId" = m.new_id FROM id_map m WHERE t."userId" = m.old_id;
UPDATE keep_auth.authenticators t SET "userId" = m.new_id FROM id_map m WHERE t."userId" = m.old_id;
UPDATE keep_auth.agent_tokens t SET "userId" = m.new_id FROM id_map m WHERE t."userId" = m.old_id;
-- Copy by column name, the columns both tables have: the kept rows have the old schema, the
-- copy has the migrated one.
CREATE FUNCTION pg_temp.copy_kept(t text) RETURNS void LANGUAGE plpgsql AS $f$
DECLARE cols text;
BEGIN
  SELECT string_agg(quote_ident(p.column_name), ', ' ORDER BY p.ordinal_position) INTO cols
  FROM information_schema.columns p
  JOIN information_schema.columns k
    ON k.table_schema = 'keep_auth' AND k.table_name = t AND k.column_name = p.column_name
  WHERE p.table_schema = 'public' AND p.table_name = t;
  EXECUTE format('INSERT INTO public.%I (%s) SELECT %s FROM keep_auth.%I', t, cols, cols, t);
END $f$;
SELECT pg_temp.copy_kept('users');
SELECT pg_temp.copy_kept('accounts');
SELECT pg_temp.copy_kept('sessions');
SELECT pg_temp.copy_kept('authenticators');
SELECT pg_temp.copy_kept('agent_tokens');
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
q() { psql "$NEXT_URL" -Atc "$1" 2>> "$LOG"; }
echo "sign-ins: $(q 'select count(*) from authenticators') passkeys, $(q 'select count(*) from accounts') Google links, $(q 'select count(*) from agent_tokens') agent keys (all staging's own); marker cleared"

# 7. The swap: a few seconds with the app stopped. Both renames are one transaction: either
#    both happen or neither does.
pm2 stop staging >> "$LOG" 2>&1 9>&-
# The plain public server (HSA-604) reads the same database. Before its first start it does not
# exist in PM2 yet, so a failed stop is fine.
pm2 stop staging-public >> "$LOG" 2>&1 9>&- || true
if sudo -u postgres psql -q -v ON_ERROR_STOP=1 >> "$LOG" 2>&1 <<SQL; then SWAPPED=1; else SWAPPED=0; fi
ALTER DATABASE $DB_NAME WITH ALLOW_CONNECTIONS false;
ALTER DATABASE $NEXT_NAME WITH ALLOW_CONNECTIONS false;
SELECT pg_terminate_backend(pid) FROM pg_stat_activity
  WHERE datname IN ('$DB_NAME', '$NEXT_NAME') AND pid <> pg_backend_pid();
DROP DATABASE IF EXISTS $PREV_NAME WITH (FORCE);
BEGIN;
ALTER DATABASE $DB_NAME RENAME TO $PREV_NAME;
ALTER DATABASE $NEXT_NAME RENAME TO $DB_NAME;
COMMIT;
SQL
# Open both again, whatever happened (an error for a missing _prev is fine).
sudo -u postgres psql -q >> "$LOG" 2>&1 <<SQL || true
ALTER DATABASE $DB_NAME WITH ALLOW_CONNECTIONS true;
ALTER DATABASE $PREV_NAME WITH ALLOW_CONNECTIONS true;
SQL
if [ "$SWAPPED" = 1 ] && [ "$APP" != "$LIVE" ]; then ln -sfn "$APP" "$LINK.new" && mv -T "$LINK.new" "$LINK"; fi
pm2 start staging >> "$LOG" 2>&1 9>&-
[ "$SWAPPED" = 1 ] || fail "the databases could not be swapped; staging runs as before"
for _ in $(seq 1 15); do
  if curl -fs -o /dev/null http://127.0.0.1:3001/; then UP=1; break; fi
  sleep 2
done
[ "${UP:-0}" = 1 ] || fail "staging does not answer after the swap. Roll back: see docs/runbooks/new-droplet.md"
# The plain public server (HSA-604): nginx sends it the show pages; it hands the rest to Next.js
# on 127.0.0.1:3001. It runs from the same app copy (the build holds it), so it starts
# after the link moves. `startOrRestart` also creates it on the first deploy.
pm2 startOrRestart "$STAGING/ecosystem.config.cjs" --only staging-public >> "$LOG" 2>&1 9>&-
for _ in $(seq 1 15); do
  if curl -fs -o /dev/null http://127.0.0.1:3011/_public/health; then PUBLIC_UP=1; break; fi
  sleep 2
done
[ "${PUBLIC_UP:-0}" = 1 ] || fail "the plain public server does not answer (Next.js staging is up). See docs/runbooks/new-droplet.md"
log "OK: $WANT, $TABLES tables, $ROWS rows, $(basename "$APP")"
echo "staging is up ($(basename "$APP")${COMMIT:+, ${COMMIT:0:8}}), data from $WANT"
