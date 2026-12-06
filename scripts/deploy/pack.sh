#!/bin/bash
# Pack a finished build into one release file: the build, the public files, and what the server
# needs to install packages and apply migrations. Run it after `npm run build`.
#   scripts/deploy/pack.sh [output-file]     (default: release.tgz)
set -euo pipefail
OUT="${1:-release.tgz}"
[ -f .next/BUILD_ID ] || { echo "error: no build here; run npm run build first"; exit 1; }
tar -czf "$OUT" --exclude=.next/cache --exclude=.next/dev \
  .next public prisma prisma.config.ts next.config.ts tsconfig.json package.json package-lock.json .nvmrc
echo "packed $(du -h "$OUT" | cut -f1) into $OUT"
