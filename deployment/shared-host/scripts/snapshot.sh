#!/usr/bin/env sh
set -eu
. "$(dirname -- "$0")/common.sh"

parse_source_args "$@"
select_source
for variable in MARKETCLAW_RELEASE_ID MARKETCLAW_NGINX_VHOST_PATH MARKETCLAW_NGINX_UPSTREAM_PATH MARKETCLAW_SNAPSHOT_ROOT; do require_value "$variable"; done
require_marketclaw_path MARKETCLAW_NGINX_VHOST_PATH
require_marketclaw_path MARKETCLAW_NGINX_UPSTREAM_PATH
require_absolute_path MARKETCLAW_SNAPSHOT_ROOT
require_release_contract
require_topology_contract
if [ "$source_name" = verified-active ]; then verify_topology_vhost; fi

if [ "$dry_run" = true ]; then
  print_plan 'exact-source-identifiers,vhost,upstream-state,container-digests,compose,env-names,database-dump,restore-list,pm2-policy,volumes,disk,memory,ports,sha256'
  exit 0
fi

if [ "$source_name" = verified-active ]; then verify_deployment_topology; fi

test -f "$MARKETCLAW_NGINX_VHOST_PATH"
test -f "$source_compose_file"
docker inspect "$source_app_container" "$source_database_container" >/dev/null
umask 077
snapshot_id=$(date -u +%Y%m%dT%H%M%SZ)
snapshot_dir="$MARKETCLAW_SNAPSHOT_ROOT/$snapshot_id"
mkdir -p "$snapshot_dir"

cp "$MARKETCLAW_NGINX_VHOST_PATH" "$snapshot_dir/market.zhengmu.cn.conf"
if [ -f "$MARKETCLAW_NGINX_UPSTREAM_PATH" ]; then cp "$MARKETCLAW_NGINX_UPSTREAM_PATH" "$snapshot_dir/active-upstream.conf"; else : > "$snapshot_dir/active-upstream.absent"; fi
cp "$source_compose_file" "$snapshot_dir/source-compose.yml"
if [ -n "$source_env_file" ]; then
  test -f "$source_env_file"
  awk -F= '/^[A-Za-z_][A-Za-z0-9_]*=/{print $1}' "$source_env_file" | LC_ALL=C sort -u > "$snapshot_dir/environment-variable-names.txt"
else
  docker inspect --format '{{range .Config.Env}}{{println .}}{{end}}' "$source_app_container" | sed -n 's/=.*//p' | LC_ALL=C sort -u > "$snapshot_dir/environment-variable-names.txt"
fi
database_dump > "$snapshot_dir/database.dump"
database_restore_list < "$snapshot_dir/database.dump" > "$snapshot_dir/database-restore-list.txt"
docker inspect --format '{{.Name}}|image={{.Image}}|status={{.State.Status}}|health={{if .State.Health}}{{.State.Health.Status}}{{else}}n/a{{end}}' "$source_app_container" "$source_database_container" > "$snapshot_dir/container-images.txt"
docker inspect --format '{{range .Mounts}}{{.Type}}|{{.Name}}|{{.Destination}}{{println}}{{end}}' "$source_app_container" "$source_database_container" > "$snapshot_dir/mounts.txt"
printf '%s\n' "required=${MARKETCLAW_PM2_REQUIRED_NAMES:-}" "optional=${MARKETCLAW_PM2_OPTIONAL_NAMES:-}" "removed=${MARKETCLAW_PM2_REMOVED_NAMES:-maxia-market}" > "$snapshot_dir/pm2-policy.txt"
if command -v pm2 >/dev/null 2>&1; then pm2 jlist | node "$profile_dir/tools/pm2-expected-services.js" snapshot "$snapshot_dir/pm2-policy.txt" > "$snapshot_dir/pm2-services.json"; else printf '%s\n' '[]' > "$snapshot_dir/pm2-services.json"; fi
df -h / > "$snapshot_dir/disk.txt"
free -h > "$snapshot_dir/memory.txt"
ss -ltn > "$snapshot_dir/listening-ports.txt"
inline_count=$(grep -Fc "proxy_pass http://127.0.0.1:$MARKETCLAW_ACTIVE_PORT;" "$MARKETCLAW_NGINX_VHOST_PATH" || true)
named_count=$(grep -Fc 'proxy_pass http://marketclaw_active;' "$MARKETCLAW_NGINX_VHOST_PATH" || true)
vhost_sha=$(sha256sum "$MARKETCLAW_NGINX_VHOST_PATH" | awk '{print $1}')
printf '%s\n' "source=$source_name" "activePort=${MARKETCLAW_EXPECTED_ACTIVE_PORT:-$MARKETCLAW_ACTIVE_PORT}" "initialCurrentPort=$MARKETCLAW_ACTIVE_PORT" "deploymentPhase=${MARKETCLAW_DEPLOYMENT_PHASE:-legacy-source}" "rollbackPort=$MARKETCLAW_ROLLBACK_PORT" "occupiedDarkPort=$MARKETCLAW_OCCUPIED_DARK_PORT" "candidatePort=$MARKETCLAW_CANDIDATE_PORT" "inlineActiveProxyCount=$inline_count" "namedUpstreamProxyCount=$named_count" "vhostSha256=$vhost_sha" > "$snapshot_dir/nginx-state.txt"
printf '%s\n' "snapshotId=$snapshot_id" "source=$source_name" "sourceProject=$source_project" "releaseId=$MARKETCLAW_RELEASE_ID" "createdAt=$(date -u +%Y-%m-%dT%H:%M:%SZ)" "expiresAfterHours=24" "secretValuesRecorded=false" > "$snapshot_dir/manifest.txt"
(
  cd "$snapshot_dir"
  sha256sum market.zhengmu.cn.conf active-upstream.* source-compose.yml environment-variable-names.txt database.dump database-restore-list.txt container-images.txt mounts.txt pm2-policy.txt pm2-services.json disk.txt memory.txt listening-ports.txt nginx-state.txt manifest.txt > SHA256SUMS
  sha256sum -c SHA256SUMS
)
printf 'snapshot=PASS source=%s snapshotId=%s expiresAfterHours=24 secretValuesRecorded=false\n' "$source_name" "$snapshot_id"
