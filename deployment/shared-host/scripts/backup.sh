#!/usr/bin/env sh
set -eu
. "$(dirname -- "$0")/common.sh"

for variable in POSTGRES_DB POSTGRES_USER MARKETCLAW_RELEASE_ID MARKETCLAW_IMAGE MARKETCLAW_BACKUP_ROOT MARKETCLAW_OFF_HOST_BACKUP_CONFIRMED; do
  require_value "$variable"
done
require_immutable_image MARKETCLAW_IMAGE
if [ "$MARKETCLAW_OFF_HOST_BACKUP_CONFIRMED" != true ]; then
  printf '%s\n' 'shared-host backup requires MARKETCLAW_OFF_HOST_BACKUP_CONFIRMED=true' >&2
  exit 1
fi
case "$MARKETCLAW_BACKUP_ROOT" in /*) ;; *) printf '%s\n' 'MARKETCLAW_BACKUP_ROOT must be an absolute approved off-host path' >&2; exit 1 ;; esac

if [ "$dry_run" = true ]; then
  print_plan 'off-host-database-dump,storage-archive,manifest,sha256,snapshot-verify'
  exit 0
fi

umask 077
backup_id=$(date -u +%Y%m%dT%H%M%SZ)
backup_dir="$MARKETCLAW_BACKUP_ROOT/$backup_id"
mkdir -p "$backup_dir"

compose config --quiet
compose exec -T postgres pg_dump --format=custom --no-owner --no-acl -U "$POSTGRES_USER" "$POSTGRES_DB" > "$backup_dir/database.dump"
compose exec -T app tar -czf - -C /opt/marketclaw/storage . > "$backup_dir/storage.tar.gz"
cp "$compose_file" "$profile_dir/Caddyfile" "$backup_dir/"
printf '%s\n' "backupId=$backup_id" "releaseId=$MARKETCLAW_RELEASE_ID" "applicationImage=$MARKETCLAW_IMAGE" "createdAt=$(date -u +%Y-%m-%dT%H:%M:%SZ)" "offHostConfirmed=true" > "$backup_dir/manifest.txt"
(
  cd "$backup_dir"
  sha256sum database.dump storage.tar.gz compose.yml Caddyfile manifest.txt > SHA256SUMS
  sha256sum -c SHA256SUMS
  tar -tzf storage.tar.gz >/dev/null
)
compose exec -T postgres pg_restore --list < "$backup_dir/database.dump" >/dev/null

printf 'backup=PASS backupId=%s offHost=true secretExposed=false\n' "$backup_id"
