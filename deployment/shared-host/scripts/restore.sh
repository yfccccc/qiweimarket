#!/usr/bin/env sh
set -eu
. "$(dirname -- "$0")/common.sh"

for variable in POSTGRES_DB POSTGRES_USER MARKETCLAW_RESTORE_APPROVED; do
  require_value "$variable"
done
if [ "$MARKETCLAW_RESTORE_APPROVED" != I_UNDERSTAND_THIS_REPLACES_RC7_DATA ]; then
  printf '%s\n' 'restore requires explicit RC7 data replacement approval' >&2
  exit 1
fi

backup_dir=${1:-}
case "$backup_dir" in /*) ;; *) printf '%s\n' 'Usage: restore.sh <absolute-off-host-backup-directory>' >&2; exit 1 ;; esac

if [ "$dry_run" = true ]; then
  print_plan 'verify-checksums,verify-dump,stop-rc7-app-caddy,restore-rc7-database-and-storage,restart-rc7,no-upstream-change'
  exit 0
fi

test -d "$backup_dir"
(
  cd "$backup_dir"
  sha256sum -c SHA256SUMS
  tar -tzf storage.tar.gz >/dev/null
)
compose exec -T postgres pg_restore --list < "$backup_dir/database.dump" >/dev/null
compose stop app caddy
compose exec -T postgres pg_restore --clean --if-exists --exit-on-error --no-owner --no-acl -U "$POSTGRES_USER" -d "$POSTGRES_DB" < "$backup_dir/database.dump"
compose run --rm --no-deps -T app sh -eu -c 'find /opt/marketclaw/storage -mindepth 1 -maxdepth 1 -exec rm -rf -- {} +; tar -xzf - -C /opt/marketclaw/storage' < "$backup_dir/storage.tar.gz"
compose up -d --no-build app caddy

printf 'restore=COMPLETE profile=SHARED_HOST_NGINX_COMPAT publicUpstreamChanged=false verification=REQUIRED\n'
