#!/usr/bin/env bash
set -Eeuo pipefail

[[ $# -ge 1 ]] || { printf '%s\n' 'usage: execute-package-entry.sh <package-relative-entry> [args...]' >&2; exit 2; }
entry=$1
shift
script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
package_root=$(CDPATH= cd -- "$script_dir/../../.." && pwd)
state_root=${MARKETCLAW_WINDOW_STATE_ROOT:?MARKETCLAW_WINDOW_STATE_ROOT is required}

[[ $entry != /* && /$entry/ != */../* && /$entry/ != */./* ]] || { printf '%s\n' 'packageEntry=FAIL reason=unsafe-entry' >&2; exit 126; }
target=$package_root/$entry
target_real=$(realpath -e -- "$target") || { printf '%s\n' 'packageEntry=FAIL reason=missing-entry' >&2; exit 126; }
package_real=$(realpath -e -- "$package_root")
[[ $target_real == "$package_real"/* && -f $target_real && -x $target_real && ! -L $target ]] || { printf '%s\n' 'packageEntry=FAIL reason=unsealed-entry' >&2; exit 126; }

"$script_dir/execution-root-contract.sh" check >/dev/null
if [[ -z ${MARKETCLAW_READONLY_EVIDENCE_DIR:-} ]]; then export MARKETCLAW_READONLY_EVIDENCE_DIR=$state_root/readonly-query-evidence; fi
for name in MARKETCLAW_CAPACITY_EVIDENCE_DIR MARKETCLAW_READONLY_EVIDENCE_DIR MARKETCLAW_CHANGE_EVIDENCE_DIR MARKETCLAW_FIXTURE_RUNTIME_DIR MARKETCLAW_ORCHESTRATOR_OUTPUT_DIR MARKETCLAW_PREFLIGHT_OUTPUT_DIR MARKETCLAW_MINUTE_ZERO_OUTPUT_DIR MARKETCLAW_NGINX_EVIDENCE_ROOT MARKETCLAW_SNAPSHOT_ROOT; do
  value=${!name:-}
  [[ -z $value ]] && continue
  value_real=$(realpath -m -- "$value")
  state_real=$(realpath -e -- "$state_root")
  [[ $value_real == "$state_real"/* ]] || { printf 'packageEntry=FAIL reason=state-path-outside-root variable=%s\n' "$name" >&2; exit 126; }
done

export MARKETCLAW_PACKAGE_ENTRY_DISPATCHED=true
exec "$target_real" "$@"
