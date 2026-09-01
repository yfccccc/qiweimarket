#!/usr/bin/env bash
set -Eeuo pipefail

script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
state_root=${MARKETCLAW_WINDOW_STATE_ROOT:?MARKETCLAW_WINDOW_STATE_ROOT is required}

"$script_dir/execution-root-contract.sh" check

state_real=$(realpath -e -- "$state_root")
case "$state_real" in
  /run/marketclaw-rc13-*) ;;
  *) printf '%s\n' 'window-state-cleanup:unsafe-root' >&2; exit 90 ;;
esac

# -xdev and -depth do not follow symlinks and fail closed on nested mounts.
find "$state_real" -xdev -mindepth 1 -depth -delete
rmdir -- "$state_real"
printf '%s\n' 'windowStateCleanup=PASS scope=EXACT_WINDOW_STATE_ROOT dockerObjectsMutated=false'
