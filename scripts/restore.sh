#!/usr/bin/env sh
set -eu

repo_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$repo_dir"

: "${POSTGRES_DB:?POSTGRES_DB is required}"
: "${POSTGRES_USER:?POSTGRES_USER is required}"
: "${MARKETCLAW_RESTORE_APPROVED:?MARKETCLAW_RESTORE_APPROVED is required}"

if [ "$MARKETCLAW_RESTORE_APPROVED" != "I_UNDERSTAND_THIS_REPLACES_DATA" ]; then
  printf '%s\n' 'Restore requires explicit replacement approval.' >&2
  exit 1
fi

snapshot_id=${1:-}
if ! printf '%s' "$snapshot_id" | grep -Eq '^[0-9]{8}T[0-9]{6}Z$'; then
  printf '%s\n' 'Usage: scripts/restore.sh <snapshot-id>' >&2
  exit 1
fi
snapshot_dir="backups/$snapshot_id"
test -d "$snapshot_dir"
(
  cd "$snapshot_dir"
  sha256sum -c SHA256SUMS
  tar -tzf storage.tar.gz >/dev/null
)
docker compose -f compose.yml exec -T postgres pg_restore --list \
  < "$snapshot_dir/database.dump" >/dev/null

docker compose -f compose.yml stop app caddy
docker compose -f compose.yml exec -T postgres \
  pg_restore --clean --if-exists --exit-on-error --no-owner --no-acl \
  -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  < "$snapshot_dir/database.dump"
docker compose -f compose.yml run --rm --no-deps -T app sh -eu -c \
  'find /opt/marketclaw/storage -mindepth 1 -maxdepth 1 -exec rm -rf -- {} +; tar -xzf - -C /opt/marketclaw/storage' \
  < "$snapshot_dir/storage.tar.gz"
docker compose -f compose.yml up -d --no-build app caddy

printf 'restore=COMPLETE snapshotId=%s verification=REQUIRED\n' "$snapshot_id"
