#!/usr/bin/env sh
set -eu
. "$(dirname -- "$0")/common.sh"

backup_dir=${1:-}
case "$backup_dir" in /*) ;; *) printf '%s\n' 'usage: restore.sh <absolute-off-host-backup-directory>' >&2; exit 2 ;; esac
for variable in MARKETCLAW_RESTORE_APPROVED MARKETCLAW_SHARED_DATABASE_CONTAINER; do require_value "$variable"; done
[ "$MARKETCLAW_RESTORE_APPROVED" = I_UNDERSTAND_THIS_REPLACES_SHARED_MARKETCLAW_DATA ] || { printf '%s\n' 'explicit shared database replacement approval is required' >&2; exit 1; }
source_database_container=$MARKETCLAW_SHARED_DATABASE_CONTAINER
if [ "$dry_run" = true ]; then print_plan 'checksums,dump-list,stop-rc8-app-caddy,restore-shared-marketclaw-database,restore-rc8-storage,restart,no-upstream-change'; exit 0; fi
test -d "$backup_dir"
(cd "$backup_dir" && sha256sum -c SHA256SUMS && tar -tzf storage.tar.gz >/dev/null)
database_restore_list < "$backup_dir/database.dump" >/dev/null
compose stop app caddy
docker exec -i "$source_database_container" sh -eu -c 'pg_restore --clean --if-exists --exit-on-error --no-owner --no-acl -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < "$backup_dir/database.dump"
compose run --rm --no-deps -T app sh -eu -c 'find /opt/marketclaw/storage -mindepth 1 -maxdepth 1 -exec rm -rf -- {} +; tar -xzf - -C /opt/marketclaw/storage' < "$backup_dir/storage.tar.gz"
compose up -d --no-build app caddy
printf 'restore=COMPLETE sharedDatabase=true publicUpstreamChanged=false verification=REQUIRED\n'
