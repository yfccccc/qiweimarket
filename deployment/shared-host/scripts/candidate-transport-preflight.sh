#!/usr/bin/env bash
set -uo pipefail

for name in MARKETCLAW_PREFLIGHT_OUTPUT_DIR MARKETCLAW_PREFLIGHT_DIRECT_HEALTH_URL MARKETCLAW_PREFLIGHT_EDGE_URL MARKETCLAW_PREFLIGHT_EDGE_HOST MARKETCLAW_PREFLIGHT_EDGE_PORT MARKETCLAW_PREFLIGHT_NGINX_CONFIG MARKETCLAW_PREFLIGHT_NGINX_PID_FILE MARKETCLAW_PREFLIGHT_NGINX_ACCESS_LOG MARKETCLAW_PREFLIGHT_NGINX_ERROR_LOG; do
  [[ -n ${!name:-} ]] || { printf 'transportPreflight=FAIL missing=%s\n' "$name" >&2; exit 2; }
done

output_dir=$MARKETCLAW_PREFLIGHT_OUTPUT_DIR
direct_health_url=$MARKETCLAW_PREFLIGHT_DIRECT_HEALTH_URL
edge_url=${MARKETCLAW_PREFLIGHT_EDGE_URL%/}
edge_host=$MARKETCLAW_PREFLIGHT_EDGE_HOST
edge_port=$MARKETCLAW_PREFLIGHT_EDGE_PORT
nginx_config=$MARKETCLAW_PREFLIGHT_NGINX_CONFIG
nginx_pid_file=$MARKETCLAW_PREFLIGHT_NGINX_PID_FILE
nginx_access_log=$MARKETCLAW_PREFLIGHT_NGINX_ACCESS_LOG
nginx_error_log=$MARKETCLAW_PREFLIGHT_NGINX_ERROR_LOG
nginx_bin=${MARKETCLAW_PREFLIGHT_NGINX_BIN:-nginx}
curl_bin=${MARKETCLAW_PREFLIGHT_CURL_BIN:-curl}
openssl_bin=${MARKETCLAW_PREFLIGHT_OPENSSL_BIN:-openssl}
ss_bin=${MARKETCLAW_PREFLIGHT_SS_BIN:-ss}
timeout_bin=${MARKETCLAW_PREFLIGHT_TIMEOUT_BIN:-timeout}
resolve=${MARKETCLAW_PREFLIGHT_RESOLVE:-$edge_host:$edge_port:127.0.0.1}
connect_to=${MARKETCLAW_PREFLIGHT_CONNECT_TO:-}
wait_seconds=${MARKETCLAW_PREFLIGHT_WAIT_SECONDS:-10}
run_id=${MARKETCLAW_PREFLIGHT_RUN_ID:-$(date -u +%Y%m%dT%H%M%SZ)-$$}
trace=$output_dir/TRANSPORT_PREFLIGHT_TRACE.jsonl
result=$output_dir/TRANSPORT_PREFLIGHT_RESULT.properties
request_contract=$output_dir/REQUEST_CONTRACT.properties
start_result=$output_dir/NGINX_START.properties
listener_snapshot=$output_dir/LISTENER_AT_REQUEST.log

umask 077
mkdir -p "$output_dir"
: > "$trace"

if [[ -n ${MARKETCLAW_BASIC_USER:-} || -n ${MARKETCLAW_BASIC_PASSWORD:-} || -n ${MARKETCLAW_PREFLIGHT_COOKIE_FILE:-} ]]; then
  printf '%s\n' 'transportPreflight=FAIL reason=credential-or-cookie-input-prohibited' >&2
  exit 2
fi
[[ $edge_url == https://* ]] || { printf '%s\n' 'transportPreflight=FAIL reason=edge-url-must-use-https' >&2; exit 2; }
[[ $edge_port =~ ^[0-9]+$ ]] && (( edge_port >= 1024 && edge_port <= 65535 )) || { printf '%s\n' 'transportPreflight=FAIL reason=edge-port-invalid' >&2; exit 2; }
[[ $wait_seconds =~ ^[0-9]+$ ]] && (( wait_seconds >= 1 && wait_seconds <= 10 )) || { printf '%s\n' 'transportPreflight=FAIL reason=wait-seconds-out-of-range' >&2; exit 2; }
[[ -r $nginx_config ]] || { printf 'transportPreflight=FAIL target=%s reason=not-readable\n' "$nginx_config" >&2; exit 126; }

edge_scheme=${edge_url%%://*}
edge_authority=${edge_url#*://}
edge_authority=${edge_authority%%/*}
actual_host=${edge_authority%%:*}
actual_port=${edge_authority##*:}
[[ $actual_host == "$edge_host" && $actual_port == "$edge_port" ]] || { printf 'transportPreflight=FAIL reason=edge-authority-mismatch actual=%s expected=%s:%s\n' "$edge_authority" "$edge_host" "$edge_port" >&2; exit 2; }

cat > "$request_contract" <<EOF
request_scheme=$edge_scheme
request_host=$edge_host
request_port=$edge_port
curl_resolve=${resolve:-NONE}
curl_connect_to=${connect_to:-NONE}
authorization_supplied=false
cookie_supplied=false
EOF

emit_step() {
  PREFLIGHT_TRACE=$trace STEP_NAME=$1 STEP_RESULT=$2 EXIT_CODE=$3 HTTP_STATUS=$4 TIMESTAMP_VALUE=$(date -Iseconds) node - <<'NODE'
const fs = require("node:fs");
fs.appendFileSync(process.env.PREFLIGHT_TRACE, JSON.stringify({
  step: process.env.STEP_NAME,
  result: process.env.STEP_RESULT,
  exit_code: Number(process.env.EXIT_CODE),
  http_status: process.env.HTTP_STATUS === "NONE" ? null : process.env.HTTP_STATUS,
  timestamp: process.env.TIMESTAMP_VALUE,
}) + "\n", { mode: 0o600 });
NODE
}

copy_error_log() {
  if [[ -r $nginx_error_log ]]; then cp "$nginx_error_log" "$output_dir/NGINX_ERROR.log"; else : > "$output_dir/NGINX_ERROR.log"; fi
}

stop_edge_after_failure() {
  if [[ -r $nginx_pid_file ]]; then
    local pid
    pid=$(cat "$nginx_pid_file" 2>/dev/null || true)
    if [[ $pid =~ ^[0-9]+$ ]] && kill -0 "$pid" 2>/dev/null; then kill -QUIT "$pid" 2>/dev/null || true; fi
  fi
}

fail_preflight() {
  local step=$1 code=$2 http_status=${3:-NONE}
  [[ $code -ne 0 ]] || code=1
  copy_error_log
  emit_step "$step" FAIL "$code" "$http_status"
  cat > "$result" <<EOF
transport_preflight=FAIL
failed_step=$step
failed_exit_code=$code
failed_http_status=$http_status
failure_timestamp=$(date -Iseconds)
request_scheme=$edge_scheme
request_host=$edge_host
request_port=$edge_port
nginx_start_exit_code=${nginx_start_exit_code:-NOT_RUN}
nginx_pid=${nginx_pid:-NONE}
listener_at_request=false
tls_sni_handshake=${tls_result:-NOT_RUN}
unauthenticated_admin_status=${admin_status:-NOT_RUN}
request_reached_temporary_nginx=false
credentials_used=false
cookies_used=false
EOF
  stop_edge_after_failure
  exit "$code"
}

direct_status=$("$curl_bin" -sS --noproxy '*' --max-time 5 -o /dev/null -w '%{http_code}' "$direct_health_url" 2> "$output_dir/DIRECT_HEALTH.stderr")
direct_exit=$?
[[ $direct_status =~ ^[0-9]{3}$ ]] || direct_status=000
if [[ $direct_exit -ne 0 || $direct_status != 200 ]]; then fail_preflight RC13_DIRECT_HEALTH "$([[ $direct_exit -ne 0 ]] && echo "$direct_exit" || echo 1)" "$direct_status"; fi
emit_step RC13_DIRECT_HEALTH PASS 0 "$direct_status"

"$nginx_bin" -t -c "$nginx_config" > "$output_dir/NGINX_TEST.stdout" 2> "$output_dir/NGINX_TEST.stderr"
nginx_test_exit=$?
[[ $nginx_test_exit -eq 0 ]] || fail_preflight NGINX_CONFIG_TEST "$nginx_test_exit"
emit_step NGINX_CONFIG_TEST PASS 0 NONE

nginx_start_timestamp=$(date -Iseconds)
"$nginx_bin" -c "$nginx_config" > "$output_dir/NGINX_START.stdout" 2> "$output_dir/NGINX_START.stderr"
nginx_start_exit_code=$?
nginx_pid=$(cat "$nginx_pid_file" 2>/dev/null || true)
cat > "$start_result" <<EOF
nginx_start_command=$nginx_bin -c $nginx_config
nginx_start_timestamp=$nginx_start_timestamp
nginx_start_exit_code=$nginx_start_exit_code
nginx_pid=${nginx_pid:-NONE}
EOF
[[ $nginx_start_exit_code -eq 0 ]] || fail_preflight NGINX_START "$nginx_start_exit_code"
emit_step NGINX_START PASS 0 NONE

listener_ready=false
for ((attempt=0; attempt<wait_seconds*5; attempt++)); do
  nginx_pid=$(cat "$nginx_pid_file" 2>/dev/null || true)
  : > "$listener_snapshot"
  "$ss_bin" -H -ltnp > "$listener_snapshot" 2> "$output_dir/SS.stderr"
  ss_exit=$?
  awk -v expected="127.0.0.1:$edge_port" '$4 == expected { found=1 } END { exit found ? 0 : 1 }' "$listener_snapshot"
  listener_exit=$?
  if [[ $ss_exit -eq 0 && $listener_exit -eq 0 && $nginx_pid =~ ^[0-9]+$ ]] && kill -0 "$nginx_pid" 2>/dev/null; then listener_ready=true; break; fi
  sleep 0.2
done
[[ $listener_ready == true ]] || fail_preflight NGINX_LISTEN_BARRIER 1
emit_step NGINX_PROCESS_ALIVE PASS 0 NONE
emit_step NGINX_LISTEN PASS 0 NONE

"$timeout_bin" 5 "$openssl_bin" s_client -connect "127.0.0.1:$edge_port" -servername "$edge_host" -verify_return_error < /dev/null > "$output_dir/TLS_HANDSHAKE.log" 2>&1
tls_exit=$?
tls_result=FAIL
if [[ $tls_exit -eq 0 ]] && grep -Eq 'Verify return code: 0 \(ok\)|Verification: OK' "$output_dir/TLS_HANDSHAKE.log"; then tls_result=PASS; fi
[[ $tls_result == PASS ]] || fail_preflight TLS_SNI_HANDSHAKE "$([[ $tls_exit -ne 0 ]] && echo "$tls_exit" || echo 1)"
emit_step TLS_SNI_HANDSHAKE PASS 0 NONE

: > "$listener_snapshot"
"$ss_bin" -H -ltnp > "$listener_snapshot" 2> "$output_dir/SS_AT_REQUEST.stderr"
ss_request_exit=$?
awk -v expected="127.0.0.1:$edge_port" '$4 == expected { found=1 } END { exit found ? 0 : 1 }' "$listener_snapshot"
listener_request_exit=$?
[[ $ss_request_exit -eq 0 && $listener_request_exit -eq 0 ]] || fail_preflight LISTENER_AT_REQUEST 1

request_id="transport-preflight-$run_id"
curl_args=(-sS --noproxy '*' --max-time 5 -D "$output_dir/UNAUTH_ADMIN.headers" -o /dev/null -w '%{http_code}' -H "X-Request-ID: $request_id")
[[ -n $resolve ]] && curl_args+=(--resolve "$resolve")
[[ -n $connect_to ]] && curl_args+=(--connect-to "$connect_to")
admin_status=$("$curl_bin" "${curl_args[@]}" "$edge_url/admin" 2> "$output_dir/UNAUTH_ADMIN.stderr")
admin_exit=$?
[[ $admin_status =~ ^[0-9]{3}$ ]] || admin_status=000
if [[ $admin_exit -ne 0 || $admin_status != 401 ]]; then fail_preflight EDGE_UNAUTHENTICATED_ADMIN "$([[ $admin_exit -ne 0 ]] && echo "$admin_exit" || echo 1)" "$admin_status"; fi
emit_step EDGE_UNAUTHENTICATED_ADMIN PASS 0 "$admin_status"

request_logged=false
for ((attempt=0; attempt<10; attempt++)); do
  if [[ -r $nginx_access_log ]] && grep -Fq "$request_id" "$nginx_access_log"; then request_logged=true; break; fi
  sleep 0.1
done
[[ $request_logged == true ]] || fail_preflight NGINX_REQUEST_CORRELATION 1 "$admin_status"
emit_step NGINX_REQUEST_CORRELATION PASS 0 "$admin_status"
copy_error_log

cat > "$result" <<EOF
transport_preflight=PASS
final_state=AWAITING_SYNTHETIC_CREDENTIAL_CONFIRMATION
failed_step=NONE
failed_exit_code=0
completed_timestamp=$(date -Iseconds)
request_scheme=$edge_scheme
request_host=$edge_host
request_port=$edge_port
curl_resolve=${resolve:-NONE}
curl_connect_to=${connect_to:-NONE}
rc13_direct_health_status=$direct_status
nginx_config_test=PASS
nginx_start_exit_code=$nginx_start_exit_code
nginx_pid=$nginx_pid
nginx_process_alive=true
listener_at_request=true
tls_sni_handshake=PASS
unauthenticated_admin_status=$admin_status
request_reached_temporary_nginx=true
credentials_used=false
cookies_used=false
business_gate_executed=false
EOF
printf 'transportPreflight=PASS finalState=AWAITING_SYNTHETIC_CREDENTIAL_CONFIRMATION edge=%s://%s:%s unauthenticatedAdmin=401 credentialsUsed=false\n' "$edge_scheme" "$edge_host" "$edge_port"
