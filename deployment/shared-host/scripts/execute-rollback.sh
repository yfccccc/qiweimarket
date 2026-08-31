#!/usr/bin/env bash
set -Euo pipefail

script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
target=${MARKETCLAW_ROLLBACK_SCRIPT:-$script_dir/rollback.sh}
[[ -r $target ]] || { printf 'executionContract=FAIL caller=%s target=%s reason=not-readable line=%s\n' "$0" "$target" "$LINENO" >&2; exit 126; }
sh "$target"
