#!/bin/bash
# Pack a finished build into one release file: the Next.js build, the plain public server, the
# public files, and what the server
# needs to install packages and apply migrations. Run it after `npm run build`.
#   scripts/deploy/pack.sh [output-file]     (default: release.tgz)
set -euo pipefail
OUT="${1:-release.tgz}"
[ -f .next/BUILD_ID ] || { echo "error: no build here; run npm run build first"; exit 1; }
[ -f build/public-server/server.mjs ] || { echo "error: no plain public server here; run npm run build first"; exit 1; }
[ -f build/link-check/check-links.mjs ] || { echo "error: no link check here; run npm run build first"; exit 1; }
# build/link-check: the link check as one file (HSA-657). On the server, in the release folder:
#   node --env-file=.env build/link-check/check-links.mjs
# build/public-server: the plain public server (HSA-604); release.sh starts it beside Next.js.
# src/lib/security-headers.ts: next.config.ts loads it at start (it imports nothing itself).
tar -czf "$OUT" --exclude=.next/cache --exclude=.next/dev \
  .next build/public-server build/link-check public prisma prisma.config.ts next.config.ts src/lib/security-headers.ts tsconfig.json package.json package-lock.json .nvmrc
echo "packed $(du -h "$OUT" | cut -f1) into $OUT"
