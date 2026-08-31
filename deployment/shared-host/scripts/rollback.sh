#!/usr/bin/env sh
set -eu
. "$(dirname -- "$0")/common.sh"

for variable in MARKETCLAW_ROLLBACK_APPROVED MARKETCLAW_NGINX_VHOST_PATH MARKETCLAW_NGINX_UPSTREAM_PATH MARKETCLAW_NGINX_EVIDENCE_ROOT; do require_value "$variable"; done
require_topology_contract
[ "$MARKETCLAW_ACTIVE_PORT" = 3212 ] && [ "$MARKETCLAW_ROLLBACK_PORT" = 3212 ] || {
  printf '%s\n' 'verified rollback target must remain RC11@127.0.0.1:3212' >&2
  exit 1
}
[ "$MARKETCLAW_ROLLBACK_APPROVED" = SWITCH_MARKETCLAW_ONLY_TO_VERIFIED_ROLLBACK ] || { printf '%s\n' 'explicit verified MarketClaw rollback approval is required' >&2; exit 1; }
if [ "$dry_run" = true ]; then
  if [ "${MARKETCLAW_EXECUTION_CONTRACT_PROBE:-false}" = true ]; then sh "$profile_dir/scripts/nginx-atomic.sh" rollback-verified >/dev/null; fi
  print_plan 'verify-sealed-active,exact-target-backup,install-verified-rollback-upstream,nginx-test,reload,active-health,preserve-candidate-and-dark-slot'
  exit 0
fi
verify_active_rollback_target
rollback_count=$(grep -Ec "^[[:space:]]*server 127\\.0\\.0\\.1:$MARKETCLAW_ROLLBACK_PORT;[[:space:]]*$" "$MARKETCLAW_NGINX_UPSTREAM_PATH" || true)
server_count=$(grep -Ec '^[[:space:]]*server ' "$MARKETCLAW_NGINX_UPSTREAM_PATH" || true)
if [ "$rollback_count" = 1 ] && [ "$server_count" = 1 ]; then
  curl -fsS --max-time 15 "http://127.0.0.1:$MARKETCLAW_ROLLBACK_PORT/api/health" >/dev/null
  printf 'rollback=PASS upstream=127.0.0.1:%s upstreamChanged=false nginxReloaded=false activePreserved=true candidatePreserved=true darkSlotModified=false otherVhostsModified=false\n' "$MARKETCLAW_ROLLBACK_PORT"
  exit 0
fi
sh "$profile_dir/scripts/nginx-atomic.sh" rollback-verified
curl -fsS --max-time 15 "http://127.0.0.1:$MARKETCLAW_ROLLBACK_PORT/api/health" >/dev/null
printf 'rollback=PASS upstream=127.0.0.1:%s upstreamChanged=true nginxReloaded=true activePreserved=true candidatePreserved=true darkSlotModified=false otherVhostsModified=false\n' "$MARKETCLAW_ROLLBACK_PORT"
