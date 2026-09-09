#!/usr/bin/env sh
set -eu
. "$(dirname -- "$0")/common.sh"

for variable in MARKETCLAW_ROLLBACK_APPROVED MARKETCLAW_NGINX_VHOST_PATH MARKETCLAW_NGINX_UPSTREAM_PATH MARKETCLAW_NGINX_EVIDENCE_ROOT; do require_value "$variable"; done
require_topology_contract
case "${MARKETCLAW_DEPLOYMENT_PHASE-}" in rollback|post-rollback) ;; *) printf '%s\n' 'rollback requires rollback or post-rollback phase' >&2; exit 1 ;; esac
if (verify_topology_vhost); then topology_status=0; else topology_status=$?; fi
[ "$topology_status" -eq 0 ] || [ "$topology_status" -eq 42 ] || { printf 'recovery=FAIL stage=normal-gate code=%s\n' "$topology_status" >&2; exit "$topology_status"; }
[ "$MARKETCLAW_ROLLBACK_APPROVED" = SWITCH_MARKETCLAW_ONLY_TO_VERIFIED_ROLLBACK ] || { printf '%s\n' 'explicit verified MarketClaw rollback approval is required' >&2; exit 1; }
if [ "$topology_status" -eq 42 ]; then
  # The recovery entry independently validates its trusted source and all results.
  sh "$profile_dir/scripts/nginx-atomic.sh" rollback-verified
  exit $?
fi
if [ "$dry_run" = true ]; then
  if [ "${MARKETCLAW_EXECUTION_CONTRACT_PROBE:-false}" = true ]; then sh "$profile_dir/scripts/nginx-atomic.sh" rollback-verified >/dev/null; fi
  print_plan 'verify-sealed-active,exact-target-backup,install-verified-rollback-upstream,nginx-test,reload,active-health,preserve-candidate-and-dark-slot'
  exit 0
fi
verify_active_rollback_target
if [ "$MARKETCLAW_DEPLOYMENT_PHASE" = post-rollback ]; then
  curl -fsS --max-time 15 "http://127.0.0.1:$MARKETCLAW_ROLLBACK_PORT/api/health" >/dev/null
  printf 'rollback=PASS upstream=127.0.0.1:%s upstreamChanged=false nginxReloaded=false activePreserved=true candidatePreserved=true darkSlotModified=false otherVhostsModified=false\n' "$MARKETCLAW_ROLLBACK_PORT"
  exit 0
fi
sh "$profile_dir/scripts/nginx-atomic.sh" rollback-verified
verify_topology_vhost post-rollback "$MARKETCLAW_ROLLBACK_PORT"
curl -fsS --max-time 15 "http://127.0.0.1:$MARKETCLAW_ROLLBACK_PORT/api/health" >/dev/null
printf 'rollback=PASS upstream=127.0.0.1:%s upstreamChanged=true nginxReloaded=true activePreserved=true candidatePreserved=true darkSlotModified=false otherVhostsModified=false\n' "$MARKETCLAW_ROLLBACK_PORT"
