#!/usr/bin/env bash
set -eu
umask 077
: "${BACKUP_KEY:?Set a separate 32-byte base64 BACKUP_KEY}"
: "${BACKUP_BUCKET:?Set a private R2 backup bucket}"
test -n "${STAGE_BUCKET:-}" && test "$BACKUP_BUCKET" != "$STAGE_BUCKET"
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
stamp=$(date -u +%Y%m%dT%H%M%SZ)
npx --no-install wrangler d1 export DB --remote --config dist/server/stage.json --output "$dir/data.sql"
node ops/snapshot.mjs seal "$dir/data.sql" "$dir/data.enc"
node ops/snapshot.mjs open "$dir/data.enc" "$dir/verify.sql"
cmp "$dir/data.sql" "$dir/verify.sql"
npx --no-install wrangler r2 object put "$BACKUP_BUCKET/$stamp.enc" --remote --file "$dir/data.enc"
