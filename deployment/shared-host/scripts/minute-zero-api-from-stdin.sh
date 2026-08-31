#!/usr/bin/env bash
set -Euo pipefail

script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
gate=${MARKETCLAW_MINUTE_ZERO_GATE_SCRIPT:-$script_dir/api-gate-observable.sh}
wrapper=${MARKETCLAW_MINUTE_ZERO_CURL_WRAPPER:-$script_dir/curl-basic-wrapper.sh}
output_dir=${MARKETCLAW_MINUTE_ZERO_OUTPUT_DIR:?MARKETCLAW_MINUTE_ZERO_OUTPUT_DIR is required}
base_url=${MARKETCLAW_MINUTE_ZERO_BASE_URL:?MARKETCLAW_MINUTE_ZERO_BASE_URL is required}
suffix=${MARKETCLAW_MINUTE_ZERO_SUFFIX:?MARKETCLAW_MINUTE_ZERO_SUFFIX is required}

umask 077
[[ -r $gate ]] || { printf 'minuteZero=FAIL target=%s reason=not-readable line=%s\n' "$gate" "$LINENO" >&2; exit 126; }
[[ -r $wrapper ]] || { printf 'minuteZero=FAIL target=%s reason=not-readable line=%s\n' "$wrapper" "$LINENO" >&2; exit 126; }
mkdir -p "$output_dir"

IFS= read -r basic_user
IFS= read -r basic_password
IFS= read -r admin_email
IFS= read -r admin_password
IFS= read -r sales_email
IFS= read -r sales_password
[[ $admin_email == *@example.invalid && $sales_email == *@example.invalid ]]
[[ ${#basic_password} -ge 24 && ${#admin_password} -ge 24 && ${#sales_password} -ge 24 ]]

cleanup_credentials() {
  basic_user= basic_password= admin_email= admin_password= sales_email= sales_password=
  unset MARKETCLAW_BASIC_USER MARKETCLAW_BASIC_PASSWORD MARKETCLAW_GATE_ADMIN_PASSWORD MARKETCLAW_GATE_SALES_PASSWORD
}
trap cleanup_credentials EXIT HUP INT TERM

export MARKETCLAW_BASIC_USER=$basic_user
export MARKETCLAW_BASIC_PASSWORD=$basic_password

request_status() {
  local mode=$1 method=$2 path=$3 request_id=$4
  local -a args=(-sS --noproxy '*' --max-time 20 -o /dev/null -w '%{http_code}' -X "$method" -H "X-Request-ID: $request_id")
  if [[ $mode == basic ]]; then
    bash "$wrapper" "${args[@]}" "$base_url$path"
  else
    "${MARKETCLAW_CURL_BIN:-curl}" "${args[@]}" "$base_url$path"
  fi
}

run_id=${MARKETCLAW_MINUTE_ZERO_RUN_ID:-$(date -u +%Y%m%dT%H%M%SZ)-$$}
no_basic=$(request_status plain GET /admin "$run_id-edge-no-basic")
[[ $no_basic == 401 ]] || { printf 'minuteZero=FAIL assertion=EDGE_NO_BASIC_AUTH expected=401 actual=%s\n' "$no_basic" >&2; exit 1; }

basic_no_session=$(request_status basic GET /admin "$run_id-basic-no-session")
case "$basic_no_session" in 302|303|307|308) ;; *) printf 'minuteZero=FAIL assertion=EDGE_BASIC_NO_SESSION expected=30x actual=%s\n' "$basic_no_session" >&2; exit 1 ;; esac

MARKETCLAW_GATE_OUTPUT_DIR="$output_dir/api-gate" \
MARKETCLAW_GATE_BASE_URL="$base_url" \
MARKETCLAW_GATE_SUFFIX="$suffix" \
MARKETCLAW_GATE_ADMIN_PASSWORD="$admin_password" \
MARKETCLAW_GATE_SALES_PASSWORD="$sales_password" \
MARKETCLAW_GATE_CURL_WRAPPER="$wrapper" \
MARKETCLAW_GATE_RUN_ID="$run_id-api" \
bash "$gate"

printf 'minuteZero=PASS edgeNoBasic=401 edgeBasicNoSession=%s apiGate=PASS externalMessages=0\n' "$basic_no_session"
