#!/usr/bin/env sh
set -eu
. "$(dirname -- "$0")/common.sh"

for variable in MARKETCLAW_ROLLBACK_APPROVED MARKETCLAW_NGINX_VHOST_PATH MARKETCLAW_NGINX_UPSTREAM_PATH MARKETCLAW_NGINX_EVIDENCE_ROOT; do require_value "$variable"; done
[ "$MARKETCLAW_ROLLBACK_APPROVED" = SWITCH_MARKETCLAW_ONLY_TO_RC5 ] || { printf '%s\n' 'explicit MarketClaw-only rollback approval is required' >&2; exit 1; }
if [ "$dry_run" = true ]; then print_plan 'exact-target-backup,install-rc5-upstream,nginx-test,reload,rc5-health,preserve-rc8'; exit 0; fi
"$profile_dir/scripts/nginx-atomic.sh" rollback-rc5
curl -fsS --max-time 15 "${MARKETCLAW_RC5_HEALTH_URL:-http://127.0.0.1:3202}/api/health" >/dev/null
printf 'rollback=PASS upstream=127.0.0.1:3202 rc8Preserved=true otherVhostsModified=false\n'
