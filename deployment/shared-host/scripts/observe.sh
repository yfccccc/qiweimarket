#!/usr/bin/env sh
set -eu

profile_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
. "$profile_dir/scripts/common.sh"

initial_snapshot=${1-}
recheck_snapshot=${2-}
[ -n "$initial_snapshot" ] && [ -f "$initial_snapshot" ] || { printf '%s\n' 'initial observation snapshot is required' >&2; exit 1; }

require_topology_contract
if (verify_topology_vhost); then topology_status=0; else topology_status=$?; fi
case "$topology_status" in
  0) topology_argument= ;;
  42) topology_argument=--topology-upstream-invalid ;;
  *) printf 'recovery=FAIL stage=normal-gate code=%s\n' "$topology_status" >&2; exit "$topology_status" ;;
esac

if decision_output=$(node "$profile_dir/tools/observation-decision.js" "$initial_snapshot" "$recheck_snapshot" "$topology_argument"); then decision_status=0; else decision_status=$?; fi
printf '%s\n' "$decision_output"
if [ "$topology_status" -eq 42 ]; then
  [ "$decision_status" -eq 2 ] && printf '%s\n' "$decision_output" | grep -q '"action":"ROLLBACK"' || { printf '%s\n' 'recovery=FAIL stage=observation-decision' >&2; exit 1; }
fi

case "$decision_status" in
  0) exit 0 ;;
  3) exit 3 ;;
  2)
    [ "${MARKETCLAW_ROLLBACK_APPROVED-}" = SWITCH_MARKETCLAW_ONLY_TO_VERIFIED_ROLLBACK ] || {
      printf '%s\n' 'rollback decision emitted; explicit verified rollback approval is required' >&2
      exit 2
    }
    MARKETCLAW_DEPLOYMENT_PHASE=rollback MARKETCLAW_EXPECTED_ACTIVE_PORT=$MARKETCLAW_CANDIDATE_PORT sh "$profile_dir/scripts/rollback.sh"
    exit 2
    ;;
  *) exit "$decision_status" ;;
esac
