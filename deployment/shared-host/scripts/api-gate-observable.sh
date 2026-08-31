#!/usr/bin/env bash
set -Euo pipefail

for name in MARKETCLAW_GATE_OUTPUT_DIR MARKETCLAW_GATE_BASE_URL MARKETCLAW_GATE_SUFFIX MARKETCLAW_GATE_ADMIN_PASSWORD MARKETCLAW_GATE_SALES_PASSWORD; do
  [[ -n "${!name:-}" ]] || { printf 'apiGate=FAIL missing=%s\n' "$name" >&2; exit 2; }
done

output_dir=$MARKETCLAW_GATE_OUTPUT_DIR
base_url=${MARKETCLAW_GATE_BASE_URL%/}
suffix=$MARKETCLAW_GATE_SUFFIX
host=${MARKETCLAW_GATE_HOST:-market.zhengmu.cn}
origin=${MARKETCLAW_GATE_ORIGIN:-https://market.zhengmu.cn}
forwarded_proto=${MARKETCLAW_GATE_FORWARDED_PROTO:-https}
forwarded_host=${MARKETCLAW_GATE_FORWARDED_HOST:-$host}
forwarded_port=${MARKETCLAW_GATE_FORWARDED_PORT:-443}
curl_bin=${MARKETCLAW_GATE_CURL_BIN:-curl}
curl_wrapper=${MARKETCLAW_GATE_CURL_WRAPPER:-}
curl_config=${MARKETCLAW_GATE_CURL_CONFIG:-}
cookie_name=${MARKETCLAW_GATE_COOKIE_NAME:-marketclaw_v1_session}
reached_nginx=${MARKETCLAW_GATE_REACHED_NGINX:-true}
reached_rc13=${MARKETCLAW_GATE_REACHED_RC13:-true}
require_edge_correlation=${MARKETCLAW_GATE_REQUIRE_EDGE_CORRELATION:-false}
run_id=${MARKETCLAW_GATE_RUN_ID:-$(date -u +%Y%m%dT%H%M%SZ)-$$}
trace=$output_dir/ASSERTION_EXECUTION_TRACE.jsonl
result=$output_dir/CANDIDATE_API_GATE_RESULT.properties
mkdir -p "$output_dir"
: > "$trace"
chmod 600 "$trace"
work=$(mktemp -d)
chmod 700 "$work"
sequence=0
business_result=PASS
business_failure_assertion=NONE
failed_line=NONE
failed_command=NONE
failed_exit_code=0
cleanup_result=PASS
last_body=
last_headers=
last_actual=000
last_curl_exit=0

redact_command() {
  printf '%s' "$1" | sed -E 's/([^[:space:]]*(PASSWORD|COOKIE|TOKEN|AUTHORIZATION)[^[:space:]]*)/[REDACTED]/Ig' | cut -c1-240
}

emit_json() {
  ASSERTION_NAME=$1 METHOD=$2 REQUEST_PATH=$3 ROLE=$4 TENANT=$5 EXPECTED_STATUS=$6 ACTUAL_STATUS=$7 CURL_EXIT_CODE=$8 REACHED_NGINX=$9 REACHED_RC13=${10} REQUEST_ID=${11} ASSERTION_RESULT=${12} PARSER_ERROR=${13} FAILURE_CLASS=${14} FAILED_LINE_VALUE=${15} FAILED_COMMAND_VALUE=${16} TIMESTAMP_VALUE=$(date -Iseconds) TRACE_TARGET=$trace node - <<'NODE'
const fs = require("node:fs");
const record = {
  assertion_name: process.env.ASSERTION_NAME,
  method: process.env.METHOD,
  path: process.env.REQUEST_PATH,
  role: process.env.ROLE,
  tenant: process.env.TENANT,
  expected_status: process.env.EXPECTED_STATUS,
  actual_status: process.env.ACTUAL_STATUS,
  curl_exit_code: Number(process.env.CURL_EXIT_CODE),
  reached_nginx: process.env.REACHED_NGINX === "true",
  reached_rc13: process.env.REACHED_RC13 === "true",
  request_id: process.env.REQUEST_ID,
  timestamp: process.env.TIMESTAMP_VALUE,
  result: process.env.ASSERTION_RESULT,
  parser_error: process.env.PARSER_ERROR === "NONE" ? null : process.env.PARSER_ERROR,
  failure_class: process.env.FAILURE_CLASS === "NONE" ? null : process.env.FAILURE_CLASS,
  failed_line: process.env.FAILED_LINE_VALUE === "NONE" ? null : Number(process.env.FAILED_LINE_VALUE),
  failed_command: process.env.FAILED_COMMAND_VALUE === "NONE" ? null : process.env.FAILED_COMMAND_VALUE,
};
fs.appendFileSync(process.env.TRACE_TARGET, JSON.stringify(record) + "\n", { mode: 0o600 });
NODE
}

record_parser() {
  local name=$1 path=$2 role=$3 tenant=$4 parser_error=$5 assertion_result=$6
  sequence=$((sequence + 1))
  emit_json "$name" PARSE "$path" "$role" "$tenant" PARSE_OK "$assertion_result" 0 "$reached_nginx" "$reached_rc13" "gate-$run_id-$sequence" "$([[ $assertion_result == PARSE_OK ]] && echo PASS || echo FAIL)" "$parser_error" "$([[ $assertion_result == PARSE_OK ]] && echo NONE || echo JSON_PARSE_FAILURE)" NONE NONE
  if [[ $assertion_result != PARSE_OK ]]; then
    business_result=FAIL
    business_failure_assertion=$name
    failed_line=$LINENO
    failed_command="parse $path"
    failed_exit_code=1
    return 1
  fi
}

request_assertion() {
  local name=$1 method=$2 path=$3 role=$4 tenant=$5 expected=$6 cookie_file=${7:-} payload=${8:-} origin_mode=${9:-correct} cookie_output=${10:-}
  sequence=$((sequence + 1))
  local request_id="gate-$run_id-$sequence" body="$work/$sequence.body" headers="$work/$sequence.headers"
  local -a args=(-sS --noproxy '*' --max-time 20 -D "$headers" -o "$body" -w '%{http_code}' -X "$method" -H "Host: $host" -H "X-Forwarded-Proto: $forwarded_proto" -H "X-Forwarded-Host: $forwarded_host" -H "X-Forwarded-Port: $forwarded_port" -H "X-Request-ID: $request_id")
  [[ $origin_mode == correct ]] && args+=(-H "Origin: $origin")
  [[ -n $cookie_file ]] && args+=(-b "$cookie_file")
  [[ -n $cookie_output ]] && args+=(-c "$cookie_output")
  [[ -n $payload ]] && args+=(-H 'content-type: application/json' --data-binary "@$payload")
  [[ -n $curl_config ]] && args+=(--config "$curl_config")
  set +e
  local actual
  if [[ -n $curl_wrapper ]]; then
    [[ -r $curl_wrapper ]] || { printf 'apiGate=FAIL helper=%s reason=not-readable line=%s\n' "$curl_wrapper" "$LINENO" >&2; return 126; }
    actual=$(bash "$curl_wrapper" "${args[@]}" "$base_url$path")
  else
    actual=$("$curl_bin" "${args[@]}" "$base_url$path")
  fi
  local curl_exit=$?
  set -e
  [[ $actual =~ ^[0-9]{3}$ ]] || actual=000
  local assertion_result=PASS failure_class=NONE
  local item_reached_nginx=$reached_nginx item_reached_rc13=$reached_rc13
  if [[ $curl_exit -ne 0 ]]; then assertion_result=FAIL; failure_class=CURL_FAILURE; fi
  if [[ $curl_exit -eq 0 && $actual != "$expected" ]]; then assertion_result=FAIL; failure_class=HTTP_STATUS_MISMATCH; fi
  if [[ $require_edge_correlation == true && $curl_exit -eq 0 ]]; then
    item_reached_nginx=false
    item_reached_rc13=false
    grep -Eiq "^x-rc13-gate-request-id:[[:space:]]*$request_id[[:space:]]*$" "$headers" && item_reached_nginx=true
    grep -Eiq '^x-rc13-gate-upstream-status:[[:space:]]*[0-9]{3}([,[:space:]]|$)' "$headers" && item_reached_rc13=true
    if [[ $item_reached_nginx != true || $item_reached_rc13 != true ]]; then assertion_result=FAIL; failure_class=EDGE_CORRELATION_FAILURE; fi
  fi
  emit_json "$name" "$method" "$path" "$role" "$tenant" "$expected" "$actual" "$curl_exit" "$item_reached_nginx" "$item_reached_rc13" "$request_id" "$assertion_result" NONE "$failure_class" NONE NONE
  last_body=$body
  last_headers=$headers
  last_actual=$actual
  last_curl_exit=$curl_exit
  if [[ $assertion_result == FAIL ]]; then
    business_result=FAIL
    business_failure_assertion=$name
    failed_line=$LINENO
    failed_command="$([[ -n $curl_wrapper ]] && echo 'bash [CURL_WRAPPER]' || echo "$curl_bin") $method $path"
    failed_exit_code=$([[ $curl_exit -ne 0 ]] && echo "$curl_exit" || echo 1)
    return 1
  fi
}

require_cookie() {
  local name=$1 headers=$2 role=$3 jar=$4
  sequence=$((sequence + 1))
  local request_id="gate-$run_id-$sequence" actual=missing assertion_result=FAIL failure_class=COOKIE_MISSING
  if grep -Eiq "^set-cookie:[[:space:]]*$cookie_name=.*;[[:space:]]*Secure([;[:space:]]|$)" "$headers" && [[ -s $jar ]]; then
    actual=present_secure
    assertion_result=PASS
    failure_class=NONE
  fi
  emit_json "$name" CHECK /api/auth/login "$role" SYNTHETIC_TENANT_A present_secure "$actual" 0 "$reached_nginx" "$reached_rc13" "$request_id" "$assertion_result" NONE "$failure_class" NONE NONE
  if [[ $assertion_result == FAIL ]]; then
    business_result=FAIL
    business_failure_assertion=$name
    failed_line=$LINENO
    failed_command="cookie-check $role /api/auth/login"
    failed_exit_code=1
    return 1
  fi
}

on_err() {
  local status=$? line=$1 command=$2
  if [[ $failed_line == NONE ]]; then
    failed_line=$line
    failed_command=$(redact_command "$command")
    failed_exit_code=$status
  fi
  return "$status"
}

on_exit() {
  local status=$?
  trap - ERR EXIT
  set +e
  if [[ ${MARKETCLAW_GATE_TEST_CLEANUP_FAIL:-false} == true ]]; then
    rm -rf -- "$work"
    cleanup_result=FAIL
  else
    rm -rf -- "$work"
    [[ ! -e $work ]] || cleanup_result=FAIL
  fi
  sequence=$((sequence + 1))
  emit_json CLEANUP CLEANUP NONE SYSTEM NONE success "$cleanup_result" 0 false false "gate-$run_id-$sequence" "$([[ $cleanup_result == PASS ]] && echo PASS || echo FAIL)" NONE "$([[ $cleanup_result == PASS ]] && echo NONE || echo CLEANUP_FAILURE)" NONE NONE
  if [[ $status -ne 0 ]]; then
    sequence=$((sequence + 1))
    emit_json SHELL_EXIT EXIT NONE SYSTEM NONE 0 "$status" "$failed_exit_code" false false "gate-$run_id-$sequence" FAIL NONE HARNESS_EXECUTION_FAILURE "$failed_line" "${failed_command:-NONE}"
  fi
  if [[ $cleanup_result == FAIL && $status -eq 0 ]]; then status=1; fi
  cat > "$result" <<EOF
gate_result=$([[ $status -eq 0 ]] && echo PASS || echo FAIL)
business_result=$business_result
business_failure_assertion=$business_failure_assertion
shell_exit_code=$status
failed_line=$failed_line
failed_command=$failed_command
failed_exit_code=$failed_exit_code
cleanup_result=$cleanup_result
external_messages=0
secret_values_recorded=false
EOF
  chmod 600 "$result"
  exit "$status"
}

trap 'on_err "$LINENO" "$BASH_COMMAND"' ERR
trap on_exit EXIT

admin_email="rc13-$suffix-admin-a@example.invalid"
sales_email="rc13-$suffix-sales-a@example.invalid"
pack_a="rc13-$suffix-pack-a"
pack_b="rc13-$suffix-pack-b"
customer_a="rc13-$suffix-customer-a"
customer_b="rc13-$suffix-customer-b"
ADMIN_EMAIL=$admin_email ADMIN_PASSWORD=$MARKETCLAW_GATE_ADMIN_PASSWORD TARGET=$work/admin.json node -e 'const fs=require("node:fs");fs.writeFileSync(process.env.TARGET,JSON.stringify({email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_PASSWORD}),{mode:0o600})'
SALES_EMAIL=$sales_email SALES_PASSWORD=$MARKETCLAW_GATE_SALES_PASSWORD TARGET=$work/sales.json node -e 'const fs=require("node:fs");fs.writeFileSync(process.env.TARGET,JSON.stringify({email:process.env.SALES_EMAIL,password:process.env.SALES_PASSWORD}),{mode:0o600})'

admin_jar=$work/admin.cookies
request_assertion ADMIN_LOGIN POST /api/auth/login ADMIN SYNTHETIC_TENANT_A 200 '' "$work/admin.json" correct "$admin_jar"
admin_headers=$last_headers
cp "$last_headers" "$work/admin-login.headers"
cp "$last_body" "$work/admin-login.body"
require_cookie ADMIN_SECURE_COOKIE "$admin_headers" ADMIN "$admin_jar"

sales_jar=$work/sales.cookies
request_assertion SALES_LOGIN POST /api/auth/login SALES SYNTHETIC_TENANT_A 200 '' "$work/sales.json" correct "$sales_jar"
sales_headers=$last_headers
require_cookie SALES_SECURE_COOKIE "$sales_headers" SALES "$sales_jar"

request_assertion ADMIN_ADMIN_API GET /api/admin ADMIN SYNTHETIC_TENANT_A 200 "$admin_jar"
request_assertion SALES_ADMIN_API GET /api/admin SALES SYNTHETIC_TENANT_A 403 "$sales_jar"
request_assertion SAME_TENANT_STATE GET "/api/state?businessPackId=$pack_a" SALES SYNTHETIC_TENANT_A 200 "$sales_jar"
same_body=$last_body
set +e
BODY=$same_body OWN=$customer_a FOREIGN=$customer_b node -e 'const s=require("node:fs").readFileSync(process.env.BODY,"utf8");JSON.parse(s);if(!s.includes(process.env.OWN)||s.includes(process.env.FOREIGN))process.exit(2)'
parse_status=$?
set -e
record_parser SAME_TENANT_JSON /api/state SALES SYNTHETIC_TENANT_A "$([[ $parse_status -eq 0 ]] && echo NONE || echo JSON_OR_FOREIGN_DATA_ERROR)" "$([[ $parse_status -eq 0 ]] && echo PARSE_OK || echo PARSE_FAILED)"

request_assertion CROSS_TENANT_STATE GET "/api/state?businessPackId=$pack_b" SALES SYNTHETIC_TENANT_B 404 "$sales_jar"
cross_body=$last_body
set +e
BODY=$cross_body node -e 'const b=JSON.parse(require("node:fs").readFileSync(process.env.BODY,"utf8"));if((b.code||b.error?.code)!=="RESOURCE_NOT_FOUND")process.exit(2)'
parse_status=$?
set -e
record_parser CROSS_TENANT_JSON /api/state SALES SYNTHETIC_TENANT_B "$([[ $parse_status -eq 0 ]] && echo NONE || echo JSON_OR_ERROR_CODE_ERROR)" "$([[ $parse_status -eq 0 ]] && echo PARSE_OK || echo PARSE_FAILED)"

TARGET=$work/draft.json ENTERPRISE="rc13-$suffix-enterprise-a" PACK=$pack_a CUSTOMER=$customer_a node -e 'const fs=require("node:fs");fs.writeFileSync(process.env.TARGET,JSON.stringify({enterpriseId:process.env.ENTERPRISE,businessPackId:process.env.PACK,customerId:process.env.CUSTOMER,channel:"wecom",conversationContext:"synthetic acceptance only",content:"Synthetic draft only; do not send."}),{mode:0o600})'
request_assertion MANUAL_SEND_BOUNDARY POST /api/channel/draft SALES SYNTHETIC_TENANT_A 200 "$sales_jar" "$work/draft.json"
draft_body=$last_body
set +e
BODY=$draft_body node -e 'const b=JSON.parse(require("node:fs").readFileSync(process.env.BODY,"utf8"));if(b.automaticSendEnabled!==false||b.remoteCallMade!==false)process.exit(2)'
parse_status=$?
set -e
record_parser MANUAL_SEND_JSON /api/channel/draft SALES SYNTHETIC_TENANT_A "$([[ $parse_status -eq 0 ]] && echo NONE || echo JSON_OR_SEND_BOUNDARY_ERROR)" "$([[ $parse_status -eq 0 ]] && echo PARSE_OK || echo PARSE_FAILED)"

request_assertion ADMIN_LOGOUT POST /api/auth/logout ADMIN SYNTHETIC_TENANT_A 200 "$admin_jar"
request_assertion SALES_LOGOUT POST /api/auth/logout SALES SYNTHETIC_TENANT_A 200 "$sales_jar"

printf 'apiGate=PASS assertions=%s externalMessages=0 trace=%s\n' "$sequence" "$trace"
