#!/usr/bin/env sh
set -eu
. "$(dirname -- "$0")/common.sh"

for variable in MARKETCLAW_VERIFY_ADMIN_EMAIL MARKETCLAW_VERIFY_ADMIN_PASSWORD MARKETCLAW_VERIFY_SALES_EMAIL MARKETCLAW_VERIFY_SALES_PASSWORD MARKETCLAW_VERIFY_CROSS_TENANT_PATH; do
  require_value "$variable"
done
case "$MARKETCLAW_VERIFY_CROSS_TENANT_PATH" in
  /api/*) ;;
  *) printf '%s\n' 'MARKETCLAW_VERIFY_CROSS_TENANT_PATH must be an approved /api/ path' >&2; exit 1 ;;
esac

if [ "$dry_run" = true ]; then
  print_plan 'health,correct-password,wrong-password,admin,sales,session,logout,tenant-isolation,rc7-only-restart-recovery'
  exit 0
fi

base_url=${MARKETCLAW_HEALTH_URL:-http://127.0.0.1:3210}
verify_restart=${MARKETCLAW_VERIFY_RESTART:-true}
case "$verify_restart" in true|false) ;; *) printf '%s\n' 'MARKETCLAW_VERIFY_RESTART must be true or false' >&2; exit 1 ;; esac

umask 077
work_dir=$(mktemp -d)
trap 'rm -rf -- "$work_dir"' EXIT HUP INT TERM

create_login_body() {
  email_variable=$1
  password_variable=$2
  output_file=$3
  MARKETCLAW_VERIFY_BODY_EMAIL_VARIABLE="$email_variable" \
  MARKETCLAW_VERIFY_BODY_PASSWORD_VARIABLE="$password_variable" \
  MARKETCLAW_VERIFY_BODY_FILE="$output_file" \
    node -e 'const fs=require("node:fs"); const e=process.env[process.env.MARKETCLAW_VERIFY_BODY_EMAIL_VARIABLE]; const p=process.env[process.env.MARKETCLAW_VERIFY_BODY_PASSWORD_VARIABLE]; fs.writeFileSync(process.env.MARKETCLAW_VERIFY_BODY_FILE, JSON.stringify({email:e,password:p}), {mode:0o600});'
}

login() {
  email_variable=$1
  password_variable=$2
  cookie_file=$3
  body_file=$4
  create_login_body "$email_variable" "$password_variable" "$body_file"
  status=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 15 -c "$cookie_file" -H 'content-type: application/json' --data-binary "@$body_file" "${base_url%/}/api/auth/login")
  test "$status" = 200
}

"$profile_dir/scripts/health-check.sh"

login MARKETCLAW_VERIFY_ADMIN_EMAIL MARKETCLAW_VERIFY_ADMIN_PASSWORD "$work_dir/admin.cookies" "$work_dir/admin.json"
login MARKETCLAW_VERIFY_SALES_EMAIL MARKETCLAW_VERIFY_SALES_PASSWORD "$work_dir/sales.cookies" "$work_dir/sales.json"

MARKETCLAW_VERIFY_WRONG_PASSWORD='marketclaw-intentionally-wrong-password' \
  create_login_body MARKETCLAW_VERIFY_ADMIN_EMAIL MARKETCLAW_VERIFY_WRONG_PASSWORD "$work_dir/wrong.json"
wrong_status=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 15 -H 'content-type: application/json' --data-binary "@$work_dir/wrong.json" "${base_url%/}/api/auth/login")
test "$wrong_status" = 401

curl -fsS --max-time 15 -b "$work_dir/admin.cookies" "${base_url%/}/admin" >/dev/null
curl -fsS --max-time 15 -b "$work_dir/sales.cookies" "${base_url%/}/wecom-sidebar/cnas-sales" >/dev/null
curl -fsS --max-time 15 -b "$work_dir/admin.cookies" "${base_url%/}/api/state" >/dev/null

isolation_status=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 15 -b "$work_dir/sales.cookies" "${base_url%/}$MARKETCLAW_VERIFY_CROSS_TENANT_PATH")
case "$isolation_status" in 403|404) ;; *) printf 'tenantIsolation=FAIL httpStatus=%s\n' "$isolation_status" >&2; exit 1 ;; esac

logout_status=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 15 -b "$work_dir/admin.cookies" -c "$work_dir/admin.cookies" -X POST "${base_url%/}/api/auth/logout")
case "$logout_status" in 200|204) ;; *) printf 'logout=FAIL httpStatus=%s\n' "$logout_status" >&2; exit 1 ;; esac
post_logout_status=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 15 -b "$work_dir/admin.cookies" "${base_url%/}/api/state")
case "$post_logout_status" in 401|403|307|308) ;; *) printf 'sessionRevocation=FAIL httpStatus=%s\n' "$post_logout_status" >&2; exit 1 ;; esac

if [ "$verify_restart" = true ]; then
  compose restart app caddy
  attempts=0
  until "$profile_dir/scripts/health-check.sh" >/dev/null 2>&1; do
    attempts=$((attempts + 1))
    if [ "$attempts" -ge 24 ]; then
      printf '%s\n' 'restartRecovery=FAIL' >&2
      exit 1
    fi
    sleep 5
  done
fi

printf 'verify=PASS correctPassword=true wrongPasswordRejected=true admin=true sales=true session=true logout=true tenantIsolation=true restartRecovery=%s secretExposed=false\n' "$verify_restart"
