#!/bin/bash
# The only command the deploy job's SSH key may run (a forced command in authorized_keys):
#   command="/path/to/ci-gate.sh /path/to/site-root",no-pty,no-port-forwarding,... ssh-ed25519 ...
# The key can deploy a release, roll back and read the status. It cannot open a shell.
set -euo pipefail
ROOT="${1:?usage: ci-gate.sh <root>}"
HERE="$(cd "$(dirname "$0")" && pwd)"
read -r ACTION ID EXTRA <<< "${SSH_ORIGINAL_COMMAND:-}"
[ -z "${EXTRA:-}" ] || { echo "error: too many words"; exit 1; }
case "$ACTION" in
  deploy)
    [[ "${ID:-}" =~ ^[0-9a-f]{40}$ ]] || { echo "error: deploy needs a full commit id"; exit 1; }
    exec "$HERE/release.sh" "$ROOT" deploy "$ID" ;;
  rollback | status)
    [ -z "${ID:-}" ] || { echo "error: $ACTION takes no argument"; exit 1; }
    exec "$HERE/release.sh" "$ROOT" "$ACTION" ;;
  *)
    echo "error: allowed commands are: deploy <commit>, rollback, status"; exit 1 ;;
esac
