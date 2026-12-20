#!/bin/bash
# Zero-downtime releases of the app on one server. An installed copy of this script runs on the
# server; it never runs from a release.
#
#   release.sh <root> deploy <id> [commit] < release.tgz   unpack, migrate, start, check, switch
#   release.sh <root> rollback [id]    switch back to release <id>, or to the one before the live one
#   release.sh <root> status           print the live and the previous release
#
# <id> is the release tag (release-YYYY-MM-DD[.n]). The release folder holds a file ".release"
# with the tag and the commit; the health check reads it.
#
# <root> is the site's folder. It holds:
#   deploy.conf    settings (see below)
#   env            the app's settings file; each release links to it as .env
#   releases/<id>  one folder for each release
#   state/         "live" and "previous": one line each, "<id> <port>"
#
# deploy.conf sets NAME (the PM2 name prefix), PORT_A and PORT_B (the two local ports),
# UPSTREAM_FILE (an nginx file this script owns) and UPSTREAM_NAME (the upstream it defines).
# Optional: KEEP (releases to keep, default 3) and LOCK_FILE (shared with other heavy jobs).
#
# The plain public server (HSA-621): a release that holds build/public-server/server.mjs also
# starts it, on its Next.js port plus PUBLIC_OFFSET (default 10: 3012 beside 3002), pointing at
# that Next.js. UPSTREAM_FILE then defines a second upstream, "<UPSTREAM_NAME>_public", which
# nginx uses for the public pages. Both upstreams change in one reload, so a visitor never gets
# one release's HTML with the other's scripts. For a release without the plain server (older
# ones, after a rollback) the public upstream is that release's Next.js, which also serves them.
#
# How a switch works: the new release starts on the port that is not live. It must answer the
# health check. Then nginx points at the new port (a graceful reload: open requests finish on the
# old port), and the old release stops. A release that fails the health check never gets traffic.
# Migrations run before the start, so they must be additive (docs/CONVENTIONS.md).
set -euo pipefail

ROOT="${1:?usage: release.sh <root> deploy <id> | rollback | status}"
ACTION="${2:?usage: release.sh <root> deploy <id> | rollback | status}"
[ -f "$ROOT/deploy.conf" ] || { echo "error: no deploy.conf in $ROOT"; exit 1; }
# shellcheck disable=SC1091
. "$ROOT/deploy.conf"
: "${NAME:?}" "${PORT_A:?}" "${PORT_B:?}" "${UPSTREAM_FILE:?}" "${UPSTREAM_NAME:?}"
KEEP="${KEEP:-3}"
PUBLIC_OFFSET="${PUBLIC_OFFSET:-10}"
LOCK_FILE="${LOCK_FILE:-$ROOT/state/lock}"
RELEASES="$ROOT/releases"
STATE="$ROOT/state"
mkdir -p "$RELEASES" "$STATE"

read_state() { # read_state live|previous  ->  sets ID and PORT (empty when there is none)
  ID=""; PORT=""
  if [ -s "$STATE/$1" ]; then read -r ID PORT < "$STATE/$1"; fi
}
other_port() { if [ "$1" = "$PORT_A" ]; then echo "$PORT_B"; else echo "$PORT_A"; fi; }
valid_id() { [[ "$1" =~ ^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$ ]]; }
public_port() { echo $(( $1 + PUBLIC_OFFSET )); }
has_public() { [ -f "$RELEASES/$1/build/public-server/server.mjs" ]; } # has_public <id>

# Every pm2 call closes the lock (9>&-): a PM2 daemon started here must not inherit it.
stop_port() { # stop_port <port>: the Next.js process and its plain public server
  pm2 delete "$NAME-$1" >/dev/null 2>&1 9>&- || true
  pm2 delete "$NAME-public-$1" >/dev/null 2>&1 9>&- || true
}

start_release() { # start_release <id> <port>
  stop_port "$2"
  NODE_ENV=production pm2 start node_modules/next/dist/bin/next --name "$NAME-$2" --cwd "$RELEASES/$1" \
    --max-memory-restart 700M -- start -H 127.0.0.1 -p "$2" >/dev/null 9>&-
  if has_public "$1"; then
    # Values set here win over the shared settings file (node --env-file never overrides them).
    PORT="$(public_port "$2")" HOST=127.0.0.1 PUBLIC_SERVER_NEXT_URL="http://127.0.0.1:$2" NODE_ENV=production \
      pm2 start build/public-server/server.mjs --name "$NAME-public-$2" --cwd "$RELEASES/$1" \
      --node-args="--env-file=$ROOT/env" --max-memory-restart 500M >/dev/null 9>&-
  fi
}

healthy() { # healthy <id> <port>: the health checks and the home page answer within 60 seconds
  local n public=""
  if has_public "$1"; then public="$(public_port "$2")"; fi
  for n in $(seq 1 30); do
    if grep -q '"status":"ok"' <<< "$(curl -fs -m 5 "http://127.0.0.1:$2/api/health")" \
      && curl -fs -m 10 -o /dev/null "http://127.0.0.1:$2/" \
      && { [ -z "$public" ] || { grep -q '"status":"ok"' <<< "$(curl -fs -m 5 "http://127.0.0.1:$public/_public/health")" \
        && curl -fs -m 10 -o /dev/null "http://127.0.0.1:$public/"; }; }; then
      return 0
    fi
    sleep 2
  done
  return 1
}

point_nginx() { # point_nginx <id> <port>: on a bad config, put the old file back and fail
  local backup="" public="$2"
  if has_public "$1"; then public="$(public_port "$2")"; fi
  if [ -f "$UPSTREAM_FILE" ]; then backup="$(sudo cat "$UPSTREAM_FILE")"; fi
  printf 'upstream %s { server 127.0.0.1:%s; }\nupstream %s_public { server 127.0.0.1:%s; }\n' \
    "$UPSTREAM_NAME" "$2" "$UPSTREAM_NAME" "$public" | sudo tee "$UPSTREAM_FILE" >/dev/null
  if ! sudo nginx -t >/dev/null 2>&1; then
    if [ -n "$backup" ]; then echo "$backup" | sudo tee "$UPSTREAM_FILE" >/dev/null; fi
    echo "error: nginx refused the new config; nothing switched"
    return 1
  fi
  sudo systemctl reload nginx
}

switch_to() { # switch_to <id> <port> <old-id> <old-port>
  # nginx refused: the new processes stop, and the old release stays live.
  if ! point_nginx "$1" "$2"; then stop_port "$2"; exit 1; fi
  if [ -n "$3" ]; then echo "$3 $4" > "$STATE/previous"; fi
  echo "$1 $2" > "$STATE/live"
  if [ -n "$4" ]; then
    sleep 10 # open requests finish on the old port
    stop_port "$4"
  fi
  pm2 save >/dev/null 9>&-
}

prune() { # keep the live release, the previous one and the newest $KEEP
  read_state live; local live="$ID"
  read_state previous; local previous="$ID"
  local kept=0 name
  # Newest first. Release names pass valid_id, so they hold no spaces.
  for name in $(ls -1t "$RELEASES"); do
    if [ "$name" = "$live" ] || [ "$name" = "$previous" ]; then continue; fi
    kept=$((kept + 1))
    if [ "$kept" -gt "$KEEP" ] && valid_id "$name"; then rm -rf "${RELEASES:?}/${name:?}"; fi
  done
}

case "$ACTION" in
  status)
    read_state live; echo "live: ${ID:-none} ${PORT:+on port $PORT}"
    read_state previous; echo "previous: ${ID:-none}"
    exit 0 ;;
esac

# One release job at a time, and never beside another heavy job that shares the lock.
exec 9>"$LOCK_FILE"
flock -w 1200 9 || { echo "error: another job holds $LOCK_FILE"; exit 1; }

case "$ACTION" in
  deploy)
    NEW="${3:?usage: release.sh <root> deploy <id> [commit] < release.tgz}"
    COMMIT="${4:-$NEW}"
    valid_id "$NEW" || { echo "error: bad release id"; exit 1; }
    [[ "$COMMIT" =~ ^[0-9a-zA-Z._-]+$ ]] || { echo "error: bad commit id"; exit 1; }
    read_state live; OLD="$ID"; OLD_PORT="$PORT"
    if [ "$NEW" = "$OLD" ]; then
      # Same name: fine for the same commit. A different commit under a live name is an error
      # (a failed tag step left the name behind); never skip it as "already live".
      LIVE_COMMIT="$(sed -n 's/.*"commit":"\([^"]*\)".*/\1/p' "$RELEASES/$OLD/.release" 2>/dev/null || true)"
      if [ "$LIVE_COMMIT" = "$COMMIT" ]; then echo "release $NEW is already live"; cat >/dev/null; exit 0; fi
      echo "error: release $NEW is live with commit ${LIVE_COMMIT:-unknown}, not $COMMIT. Use a new name."
      exit 1
    fi
    DIR="$RELEASES/$NEW"
    rm -rf "${RELEASES:?}/${NEW:?}"
    mkdir "$DIR"
    tar -xzf - -C "$DIR"
    ln -s "$ROOT/env" "$DIR/.env"
    printf '{"tag":"%s","commit":"%s"}\n' "$NEW" "$COMMIT" > "$DIR/.release"
    cd "$DIR"
    # Packages only: the build came with the release. The server never builds.
    npm ci --no-audit --no-fund --silent
    npx prisma migrate deploy >/dev/null
    NEW_PORT="$PORT_A"
    if [ -n "$OLD_PORT" ]; then NEW_PORT="$(other_port "$OLD_PORT")"; fi
    start_release "$NEW" "$NEW_PORT"
    if ! healthy "$NEW" "$NEW_PORT"; then
      stop_port "$NEW_PORT"
      cd "$ROOT" && rm -rf "${RELEASES:?}/${NEW:?}"
      echo "error: release $NEW failed its health check; ${OLD:-nothing} stays live"
      exit 1
    fi
    switch_to "$NEW" "$NEW_PORT" "$OLD" "$OLD_PORT"
    prune
    echo "release $NEW is live on port $NEW_PORT (before: ${OLD:-none})" ;;
  rollback)
    read_state live; OLD="$ID"; OLD_PORT="$PORT"
    read_state previous; BACK="$ID"
    if [ -n "${3:-}" ]; then
      BACK="$3"
      valid_id "$BACK" || { echo "error: bad release id"; exit 1; }
      if [ "$BACK" = "$OLD" ]; then echo "release $BACK is already live"; exit 0; fi
      [ -d "$RELEASES/$BACK" ] || { echo "error: release $BACK is not on the server (it keeps only the last few); release it again"; exit 1; }
    fi
    [ -n "$BACK" ] && [ -d "$RELEASES/$BACK" ] || { echo "error: no previous release to go back to"; exit 1; }
    BACK_PORT="$(other_port "$OLD_PORT")"
    start_release "$BACK" "$BACK_PORT"
    if ! healthy "$BACK" "$BACK_PORT"; then
      stop_port "$BACK_PORT"
      echo "error: release $BACK failed its health check; $OLD stays live"
      exit 1
    fi
    switch_to "$BACK" "$BACK_PORT" "$OLD" "$OLD_PORT"
    echo "rolled back: release $BACK is live on port $BACK_PORT (before: $OLD)" ;;
  *)
    echo "usage: release.sh <root> deploy <id> [commit] | rollback [id] | status"; exit 1 ;;
esac
