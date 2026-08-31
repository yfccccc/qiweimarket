#!/usr/bin/env bash
set -Euo pipefail

script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
target=${MARKETCLAW_CUTOVER_SCRIPT:-$script_dir/nginx-atomic.sh}
[[ -r $target ]] || { printf 'executionContract=FAIL caller=%s target=%s reason=not-readable line=%s\n' "$0" "$target" "$LINENO" >&2; exit 126; }
sh "$target" switch-candidate
