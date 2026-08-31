#!/usr/bin/env bash
set -Euo pipefail

[[ -n ${MARKETCLAW_BASIC_USER:-} ]] || { printf '%s\n' 'curlWrapper=FAIL missing=MARKETCLAW_BASIC_USER' >&2; exit 2; }
[[ -n ${MARKETCLAW_BASIC_PASSWORD:-} ]] || { printf '%s\n' 'curlWrapper=FAIL missing=MARKETCLAW_BASIC_PASSWORD' >&2; exit 2; }

curl_bin=${MARKETCLAW_CURL_BIN:-curl}
resolve=${MARKETCLAW_BASIC_RESOLVE:-market.zhengmu.cn:443:127.0.0.1}
args=(--user "$MARKETCLAW_BASIC_USER:$MARKETCLAW_BASIC_PASSWORD")
[[ -n $resolve ]] && args=(--resolve "$resolve" "${args[@]}")
exec "$curl_bin" "${args[@]}" "$@"
