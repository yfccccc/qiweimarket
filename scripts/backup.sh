#!/usr/bin/env sh
set -eu

repo_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$repo_dir"

: "${POSTGRES_DB:?POSTGRES_DB is required}"
: "${POSTGRES_USER:?POSTGRES_USER is required}"
: "${MARKETCLAW_RELEASE_ID:?MARKETCLAW_RELEASE_ID is required}"
: "${MARKETCLAW_IMAGE:?MARKETCLAW_IMAGE is required}"

umask 077
snapshot_id="$(date -u +%Y%m%dT%H%M%SZ)"
snapshot_dir="backups/$snapshot_id"
mkdir -p "$snapshot_dir"

docker compose -f compose.yml config --quiet
docker compose -f compose.yml exec -T postgres \
  pg_dump --format=custom --no-owner --no-acl -U "$POSTGRES_USER" "$POSTGRES_DB" \
  > "$snapshot_dir/database.dump"
docker compose -f compose.yml exec -T app \
  tar -czf - -C /opt/marketclaw/storage . \
  > "$snapshot_dir/storage.tar.gz"

cp compose.yml Caddyfile "$snapshot_dir/"
printf '%s\n' \
  "snapshotId=$snapshot_id" \
  "releaseId=$MARKETCLAW_RELEASE_ID" \
  "applicationImage=$MARKETCLAW_IMAGE" \
  "createdAt=$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  > "$snapshot_dir/manifest.txt"

(
  cd "$snapshot_dir"
  sha256sum database.dump storage.tar.gz compose.yml Caddyfile manifest.txt > SHA256SUMS
  sha256sum -c SHA256SUMS
  tar -tzf storage.tar.gz >/dev/null
)
docker compose -f compose.yml exec -T postgres pg_restore --list \
  < "$snapshot_dir/database.dump" >/dev/null

printf 'snapshot=PASS snapshotId=%s path=%s\n' "$snapshot_id" "$snapshot_dir"
