#!/usr/bin/env sh
set -eu
. "$(dirname -- "$0")/common.sh"

parse_source_args "$@"
select_source
for variable in MARKETCLAW_RELEASE_ID MARKETCLAW_BACKUP_ROOT MARKETCLAW_BACKUP_STORAGE_CLASS MARKETCLAW_NGINX_VHOST_PATH MARKETCLAW_NGINX_UPSTREAM_PATH; do require_value "$variable"; done
require_absolute_path MARKETCLAW_BACKUP_ROOT
require_marketclaw_path MARKETCLAW_NGINX_VHOST_PATH
require_marketclaw_path MARKETCLAW_NGINX_UPSTREAM_PATH
case "$MARKETCLAW_BACKUP_STORAGE_CLASS" in
  off-host) [ "${MARKETCLAW_OFF_HOST_BACKUP_CONFIRMED:-false}" = true ] || { printf '%s\n' 'off-host backup confirmation is required' >&2; exit 1; } ;;
  host-local) [ "${MARKETCLAW_HOST_LOCAL_BACKUP_APPROVED:-}" = ALLOW_MARKETCLAW_ONLY_HOST_LOCAL_BACKUP ] || { printf '%s\n' 'explicit MarketClaw-only host-local backup approval is required' >&2; exit 1; } ;;
  *) printf '%s\n' 'MARKETCLAW_BACKUP_STORAGE_CLASS must be off-host or host-local' >&2; exit 1 ;;
esac

require_release_contract
if [ "$source_name" = verified-active ]; then verify_predeploy_vhost; fi
if [ "$dry_run" = true ]; then
  print_plan 'exact-source,database-dump,storage-archive,temporary-database-restore,table-count,drop-temporary-database,manifest,sha256'
  exit 0
fi

if [ "$source_name" = verified-active ]; then verify_sealed_predeploy_topology; fi

umask 077
backup_id=$(date -u +%Y%m%dT%H%M%SZ)
backup_dir="$MARKETCLAW_BACKUP_ROOT/$backup_id"
mkdir -p "$backup_dir"
database_dump > "$backup_dir/database.dump"
database_restore_list < "$backup_dir/database.dump" > "$backup_dir/database-restore-list.txt"
case "$source_name" in
  rc5-current) tar -czf "$backup_dir/storage.tar.gz" -C "$source_storage_path" . ;;
  rc8-current|verified-active) docker exec "$source_app_container" tar -czf - -C /opt/marketclaw/storage . > "$backup_dir/storage.tar.gz" ;;
esac

verify_database="marketclaw_restore_verify_${backup_id%%Z}"
docker exec "$source_database_container" sh -eu -c 'createdb -U "$POSTGRES_USER" "$1"' sh "$verify_database"
cleanup_verify_database() { docker exec "$source_database_container" sh -eu -c 'dropdb --if-exists -U "$POSTGRES_USER" "$1"' sh "$verify_database" >/dev/null 2>&1 || true; }
trap cleanup_verify_database EXIT HUP INT TERM
docker exec -i "$source_database_container" sh -eu -c 'pg_restore --exit-on-error --no-owner --no-acl -U "$POSTGRES_USER" -d "$1"' sh "$verify_database" < "$backup_dir/database.dump"
restored_tables=$(MARKETCLAW_SHARED_DATABASE_CONTAINER=$source_database_container bash "$profile_dir/scripts/sealed-readonly-query.sh" restored-table-count BACKUP_ISOLATED_RESTORE_VERIFY "$verify_database")
[ "$restored_tables" -gt 0 ]
cleanup_verify_database
trap - EXIT HUP INT TERM

cp "$source_compose_file" "$backup_dir/source-compose.yml"
cp "$MARKETCLAW_NGINX_VHOST_PATH" "$backup_dir/market.zhengmu.cn.conf"
if [ -f "$MARKETCLAW_NGINX_UPSTREAM_PATH" ]; then cp "$MARKETCLAW_NGINX_UPSTREAM_PATH" "$backup_dir/active-upstream.conf"; else : > "$backup_dir/active-upstream.absent"; fi
printf '%s\n' "backupId=$backup_id" "source=$source_name" "releaseId=$MARKETCLAW_RELEASE_ID" "restoredTableCount=$restored_tables" "createdAt=$(date -u +%Y-%m-%dT%H:%M:%SZ)" "storageClass=$MARKETCLAW_BACKUP_STORAGE_CLASS" "offHostConfirmed=${MARKETCLAW_OFF_HOST_BACKUP_CONFIRMED:-false}" "secretValuesRecorded=false" > "$backup_dir/manifest.txt"
(
  cd "$backup_dir"
  sha256sum database.dump database-restore-list.txt storage.tar.gz source-compose.yml market.zhengmu.cn.conf active-upstream.* manifest.txt > SHA256SUMS
  sha256sum -c SHA256SUMS
  tar -tzf storage.tar.gz >/dev/null
)
printf 'backup=PASS source=%s backupId=%s storageClass=%s offHost=%s restoreVerified=true restoredTableCount=%s secretExposed=false\n' "$source_name" "$backup_id" "$MARKETCLAW_BACKUP_STORAGE_CLASS" "${MARKETCLAW_OFF_HOST_BACKUP_CONFIRMED:-false}" "$restored_tables"
