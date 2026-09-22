#!/usr/bin/env sh
set -eu
. "$(dirname -- "$0")/common.sh"
old_hash=4857a9898a8b8abc10eb7f6067c7b6efbae9dcf7a0c493f28c65b648f5d2ea4b
new_hash=c434b388e3264802476e1b6fd768056c072c8f8b59e9f29bd013282476751f9e
test "${MARKETCLAW_TOPOLOGY_VHOST_SHA256-}" = "$old_hash"
test "${MARKETCLAW_MIGRATED_VHOST_SHA256-}" = "$old_hash"
require_topology_contract
require_absolute_path MARKETCLAW_NGINX_EVIDENCE_ROOT
test "${MARKETCLAW_APPLICATION_AUTH_APPROVED-}" = REMOVE_MARKETCLAW_TEST_CHALLENGE
verify_topology_vhost
if [ "$dry_run" = true ]; then
  printf '%s\n' 'applicationAuthChange=DRY_RUN_VERIFIED'
  exit 0
fi
mkdir -p "$MARKETCLAW_NGINX_EVIDENCE_ROOT"
backup=$(mktemp -d "$MARKETCLAW_NGINX_EVIDENCE_ROOT/application-auth-XXXXXXXX")
chmod 700 "$backup"
cp -p "$MARKETCLAW_NGINX_VHOST_PATH" "$backup/vhost.before"
cp -p "$MARKETCLAW_NGINX_UPSTREAM_PATH" "$backup/upstream.before"
sha256sum "$backup/vhost.before" "$backup/upstream.before" > "$backup/SHA256SUMS"
replacement="${MARKETCLAW_NGINX_VHOST_PATH}.application-auth-$$"
node "$profile_dir/tools/nginx-application-auth.js" "$MARKETCLAW_NGINX_VHOST_PATH" "$replacement"
chmod --reference="$MARKETCLAW_NGINX_VHOST_PATH" "$replacement"
chown --reference="$MARKETCLAW_NGINX_VHOST_PATH" "$replacement"
restore() {
  trap - EXIT HUP INT TERM
  cp -p "$backup/vhost.before" "$replacement"
  mv -f "$replacement" "$MARKETCLAW_NGINX_VHOST_PATH"
  export MARKETCLAW_TOPOLOGY_VHOST_SHA256="$old_hash" MARKETCLAW_MIGRATED_VHOST_SHA256="$old_hash"
  verify_topology_vhost && nginx -t && nginx -s reload || { printf '%s\n' 'CONFIG_RESTORE_FAILED' >&2; exit 2; }
  printf 'applicationAuthChange=RESTORED backup=%s\n' "$backup" >&2
  exit 1
}
trap restore EXIT HUP INT TERM
# Revalidate the complete original immediately before atomic replacement.
verify_topology_vhost
mv -f "$replacement" "$MARKETCLAW_NGINX_VHOST_PATH"
export MARKETCLAW_TOPOLOGY_VHOST_SHA256="$new_hash" MARKETCLAW_MIGRATED_VHOST_SHA256="$new_hash"
verify_topology_vhost
nginx -t
nginx -s reload
curl --fail --silent --show-error --max-time 15 --resolve market.zhengmu.cn:443:127.0.0.1 https://market.zhengmu.cn/api/health > /dev/null
verify_topology_vhost
trap - EXIT HUP INT TERM
printf 'applicationAuthChange=PASS backup=%s vhostSha256=%s\n' "$backup" "$new_hash"
