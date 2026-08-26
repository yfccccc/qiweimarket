#!/usr/bin/env sh
set -eu
. "$(dirname -- "$0")/common.sh"

for variable in POSTGRES_DB POSTGRES_USER MARKETCLAW_RELEASE_ID MARKETCLAW_IMAGE MARKETCLAW_NGINX_VHOST_PATH MARKETCLAW_NGINX_UPSTREAM_PATH MARKETCLAW_SNAPSHOT_ROOT; do
  require_value "$variable"
done
require_immutable_image MARKETCLAW_IMAGE
require_marketclaw_path MARKETCLAW_NGINX_VHOST_PATH
require_marketclaw_path MARKETCLAW_NGINX_UPSTREAM_PATH
case "$MARKETCLAW_SNAPSHOT_ROOT" in /*) ;; *) printf '%s\n' 'MARKETCLAW_SNAPSHOT_ROOT must be an absolute approved path' >&2; exit 1 ;; esac

if [ "$dry_run" = true ]; then
  print_plan 'target-vhost,active-upstream,container-digests,compose,env-names,database,volumes,disk,memory,ports,sha256'
  exit 0
fi

test -f "$MARKETCLAW_NGINX_VHOST_PATH"
test -f "$MARKETCLAW_NGINX_UPSTREAM_PATH"
umask 077
snapshot_id=$(date -u +%Y%m%dT%H%M%SZ)
snapshot_dir="$MARKETCLAW_SNAPSHOT_ROOT/$snapshot_id"
mkdir -p "$snapshot_dir"

cp "$MARKETCLAW_NGINX_VHOST_PATH" "$snapshot_dir/market.zhengmu.cn.conf"
cp "$MARKETCLAW_NGINX_UPSTREAM_PATH" "$snapshot_dir/active-upstream.conf"
cp "$compose_file" "$profile_dir/Caddyfile" "$snapshot_dir/"

env_file=${MARKETCLAW_ENV_FILE:-$profile_dir/.env}
test -f "$env_file"
awk -F= '/^[A-Za-z_][A-Za-z0-9_]*=/{print $1}' "$env_file" | LC_ALL=C sort -u > "$snapshot_dir/environment-variable-names.txt"

compose exec -T postgres pg_dump --format=custom --no-owner --no-acl -U "$POSTGRES_USER" "$POSTGRES_DB" > "$snapshot_dir/database.dump"
compose ps -q | xargs -r docker inspect --format '{{.Name}}|image={{.Image}}|status={{.State.Status}}|health={{if .State.Health}}{{.State.Health.Status}}{{else}}n/a{{end}}' > "$snapshot_dir/container-images.txt"
docker volume ls --filter "label=com.docker.compose.project=$project_name" --format '{{.Name}}' > "$snapshot_dir/volumes.txt"
df -h / > "$snapshot_dir/disk.txt"
free -h > "$snapshot_dir/memory.txt"
ss -ltn > "$snapshot_dir/listening-ports.txt"
printf '%s\n' "snapshotId=$snapshot_id" "releaseId=$MARKETCLAW_RELEASE_ID" "applicationImage=$MARKETCLAW_IMAGE" "createdAt=$(date -u +%Y-%m-%dT%H:%M:%SZ)" "expiresAfterHours=24" > "$snapshot_dir/manifest.txt"

(
  cd "$snapshot_dir"
  sha256sum market.zhengmu.cn.conf active-upstream.conf compose.yml Caddyfile environment-variable-names.txt database.dump container-images.txt volumes.txt disk.txt memory.txt listening-ports.txt manifest.txt > SHA256SUMS
  sha256sum -c SHA256SUMS
)
compose exec -T postgres pg_restore --list < "$snapshot_dir/database.dump" >/dev/null

printf 'snapshot=PASS snapshotId=%s expiresAfterHours=24 secretValuesRecorded=false\n' "$snapshot_id"
