#!/usr/bin/env sh
set -eu
. "$(dirname -- "$0")/common.sh"

for variable in MARKETCLAW_NGINX_VHOST_PATH MARKETCLAW_NGINX_UPSTREAM_PATH MARKETCLAW_ROLLBACK_APPROVED MARKETCLAW_ROLLBACK_EVIDENCE_ROOT; do
  require_value "$variable"
done
require_marketclaw_path MARKETCLAW_NGINX_VHOST_PATH
require_marketclaw_path MARKETCLAW_NGINX_UPSTREAM_PATH
if [ "$MARKETCLAW_ROLLBACK_APPROVED" != SWITCH_MARKETCLAW_ONLY_TO_RC5 ]; then
  printf '%s\n' 'rollback requires explicit MarketClaw-only approval' >&2
  exit 1
fi
case "$MARKETCLAW_ROLLBACK_EVIDENCE_ROOT" in /*) ;; *) printf '%s\n' 'MARKETCLAW_ROLLBACK_EVIDENCE_ROOT must be absolute' >&2; exit 1 ;; esac

rc5_template="$profile_dir/nginx/upstream-rc5-rollback.conf"
test -f "$rc5_template"

if [ "$dry_run" = true ]; then
  print_plan 'backup-active-upstream,install-reviewed-rc5-upstream,nginx-test,reload,rc5-health,preserve-rc7-data-and-logs'
  exit 0
fi

test -f "$MARKETCLAW_NGINX_VHOST_PATH"
test -f "$MARKETCLAW_NGINX_UPSTREAM_PATH"
umask 077
evidence_id=$(date -u +%Y%m%dT%H%M%SZ)
evidence_dir="$MARKETCLAW_ROLLBACK_EVIDENCE_ROOT/$evidence_id"
mkdir -p "$evidence_dir"
cp "$MARKETCLAW_NGINX_VHOST_PATH" "$evidence_dir/market.zhengmu.cn.conf.before-rollback"
cp "$MARKETCLAW_NGINX_UPSTREAM_PATH" "$evidence_dir/active-upstream.conf.before-rollback"
cp "$rc5_template" "$MARKETCLAW_NGINX_UPSTREAM_PATH"
nginx -t
nginx -s reload
curl -fsS --max-time 15 "${MARKETCLAW_RC5_HEALTH_URL:-http://127.0.0.1:3202}/api/build-info" >/dev/null
sha256sum "$evidence_dir"/* > "$evidence_dir/SHA256SUMS"

printf 'rollback=PASS upstream=127.0.0.1:3202 rc7DataPreserved=true otherVhostsModified=false\n'
