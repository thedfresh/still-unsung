#!/bin/bash
# The only command the deploy job's SSH key may run (a forced command in authorized_keys):
#   command="/path/to/ci-gate.sh /path/to/site-root",no-pty,no-port-forwarding,... ssh-ed25519 ...
# The key can deploy a release, roll back, read the status, list the applied migrations and take
# a backup. It cannot open a shell.
#
#   deploy <tag> <commit>   < release.tgz
#   rollback [tag]
#   status
#   migrations              print the names of the migrations the database has applied
#   backup                  run backup-prod.sh (HSA-17) beside this script; stop when it is missing
set -euo pipefail
ROOT="${1:?usage: ci-gate.sh <root>}"
HERE="$(cd "$(dirname "$0")" && pwd)"
read -r ACTION ID COMMIT EXTRA <<< "${SSH_ORIGINAL_COMMAND:-}"
[ -z "${EXTRA:-}" ] || { echo "error: too many words"; exit 1; }
TAG_PATTERN='^release-[0-9]{4}-[0-9]{2}-[0-9]{2}(\.[0-9]+)?$'
COMMIT_PATTERN='^[0-9a-f]{40}$'
case "$ACTION" in
  deploy)
    [[ "${ID:-}" =~ $TAG_PATTERN ]] || { echo "error: deploy needs a release tag like release-2026-12-10"; exit 1; }
    [[ "${COMMIT:-}" =~ $COMMIT_PATTERN ]] || { echo "error: deploy needs a full commit id"; exit 1; }
    exec "$HERE/release.sh" "$ROOT" deploy "$ID" "$COMMIT" ;;
  rollback)
    [ -z "${COMMIT:-}" ] || { echo "error: rollback takes at most one argument"; exit 1; }
    if [ -z "${ID:-}" ]; then exec "$HERE/release.sh" "$ROOT" rollback; fi
    [[ "$ID" =~ $TAG_PATTERN || "$ID" =~ $COMMIT_PATTERN ]] || { echo "error: rollback needs a release tag"; exit 1; }
    exec "$HERE/release.sh" "$ROOT" rollback "$ID" ;;
  status)
    [ -z "${ID:-}" ] || { echo "error: status takes no argument"; exit 1; }
    exec "$HERE/release.sh" "$ROOT" status ;;
  migrations)
    [ -z "${ID:-}" ] || { echo "error: migrations takes no argument"; exit 1; }
    set -a
    # shellcheck disable=SC1091
    . "$ROOT/env"
    set +a
    # psql does not read Prisma's "?schema=" option.
    URL="${DATABASE_URL%%\?*}"
    exec psql "$URL" -At -c 'SELECT migration_name FROM _prisma_migrations ORDER BY migration_name' ;;
  backup)
    [ -z "${ID:-}" ] || { echo "error: backup takes no argument"; exit 1; }
    if [ ! -x "$HERE/backup-prod.sh" ]; then
      echo "error: no backup script (backup-prod.sh) is installed yet (HSA-17). The release stops here."
      exit 1
    fi
    exec "$HERE/backup-prod.sh" "$ROOT" ;;
  *)
    echo "error: allowed commands are: deploy <tag> <commit>, rollback [tag], status, migrations, backup"; exit 1 ;;
esac
