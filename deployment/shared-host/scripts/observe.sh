#!/usr/bin/env sh
set -eu

profile_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
. "$profile_dir/scripts/common.sh"

initial_snapshot=${1-}
recheck_snapshot=${2-}
[ -n "$initial_snapshot" ] && [ -f "$initial_snapshot" ] || { printf '%s\n' 'initial observation snapshot is required' >&2; exit 1; }

require_topology_contract
[ "$MARKETCLAW_ACTIVE_PORT" = 3212 ] && [ "$MARKETCLAW_ROLLBACK_PORT" = 3212 ] || {
  printf '%s\n' 'observation rollback target must remain the sealed RC11 port 3212' >&2
  exit 1
}

set +e
if [ -n "$recheck_snapshot" ]; then
  node "$profile_dir/tools/observation-decision.js" "$initial_snapshot" "$recheck_snapshot"
else
  node "$profile_dir/tools/observation-decision.js" "$initial_snapshot"
fi
decision_status=$?
set -e

case "$decision_status" in
  0) exit 0 ;;
  3) exit 3 ;;
  2)
    [ "${MARKETCLAW_ROLLBACK_APPROVED-}" = SWITCH_MARKETCLAW_ONLY_TO_VERIFIED_ROLLBACK ] || {
      printf '%s\n' 'rollback decision emitted; explicit verified rollback approval is required' >&2
      exit 2
    }
    sh "$profile_dir/scripts/rollback.sh"
    exit 2
    ;;
  *) exit "$decision_status" ;;
esac
