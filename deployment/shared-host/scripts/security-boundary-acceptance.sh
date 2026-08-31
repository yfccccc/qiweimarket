#!/usr/bin/env sh
set -eu

for variable in MARKETCLAW_ACCEPTANCE_SUFFIX MARKETCLAW_ACCEPTANCE_ADMIN_PASSWORD MARKETCLAW_ACCEPTANCE_SALES_PASSWORD MARKETCLAW_ACCEPTANCE_BASE_URL MARKETCLAW_ACCEPTANCE_HOST; do
  eval "value=\${$variable-}"
  [ -n "$value" ] || { printf 'securityBoundaryHarness=FAIL missing=%s\n' "$variable" >&2; exit 1; }
done

suffix=$MARKETCLAW_ACCEPTANCE_SUFFIX
base_url=${MARKETCLAW_ACCEPTANCE_BASE_URL%/}
edge_url=${MARKETCLAW_ACCEPTANCE_EDGE_URL-}
host=$MARKETCLAW_ACCEPTANCE_HOST
forwarded_proto=${MARKETCLAW_ACCEPTANCE_FORWARDED_PROTO:-https}
origin=${MARKETCLAW_ACCEPTANCE_ORIGIN:-$forwarded_proto://$host}
work=$(mktemp -d)
umask 077
trap 'rm -rf -- "$work"' EXIT HUP INT TERM

admin_email="rc13-$suffix-admin-a@example.invalid"
sales_email="rc13-$suffix-sales-a@example.invalid"
pack_a="rc13-$suffix-pack-a"
pack_b="rc13-$suffix-pack-b"
customer_a="rc13-$suffix-customer-a"
customer_b="rc13-$suffix-customer-b"

write_login() {
  email=$1 password_name=$2 target=$3
  MARKETCLAW_EMAIL="$email" MARKETCLAW_PASSWORD_NAME="$password_name" MARKETCLAW_TARGET="$target" node - <<'NODE'
const fs = require("node:fs");
fs.writeFileSync(process.env.MARKETCLAW_TARGET, JSON.stringify({
  email: process.env.MARKETCLAW_EMAIL,
  password: process.env[process.env.MARKETCLAW_PASSWORD_NAME]
}), { mode: 0o600 });
NODE
}

status() {
  body=$1 headers=$2
  shift 2
  curl -sS --noproxy '*' --max-time 20 -D "$headers" -o "$body" -w '%{http_code}' "$@"
}

assert_status() {
  name=$1 expected=$2 actual=$3 method=$4 path=$5 role=$6 tenant=$7 origin_mode=$8 reached_nginx=$9 reached_rc13=${10}
  printf 'security_assertion_name=%s request_method=%s request_path=%s request_role=%s request_tenant=%s request_origin_mode=%s expected_http_status=%s actual_http_status=%s failure_reached_nginx=%s failure_reached_rc13=%s\n' \
    "$name" "$method" "$path" "$role" "$tenant" "$origin_mode" "$expected" "$actual" "$reached_nginx" "$reached_rc13"
  [ "$actual" = "$expected" ] || exit 1
}

json_code() {
  MARKETCLAW_BODY=$1 node -e 'const b=JSON.parse(require("node:fs").readFileSync(process.env.MARKETCLAW_BODY));process.stdout.write(String(b.code||b.error?.code||"NONE"))'
}

cookie_header() {
  awk -F ': ' 'tolower($1) == "set-cookie" { split($2, fields, ";"); if (fields[1] ~ /^marketclaw_session=/) value=fields[1] } END { if (value) printf "%s", value }' "$1" | tr -d '\r'
}

write_login "$admin_email" MARKETCLAW_ACCEPTANCE_ADMIN_PASSWORD "$work/admin-login.json"
write_login "$sales_email" MARKETCLAW_ACCEPTANCE_SALES_PASSWORD "$work/sales-login.json"
admin_login=$(status "$work/admin-login.body" "$work/admin-login.headers" -c "$work/admin.cookies" -H "Host: $host" -H "X-Forwarded-Proto: $forwarded_proto" -H 'content-type: application/json' --data-binary "@$work/admin-login.json" "$base_url/api/auth/login")
sales_login=$(status "$work/sales-login.body" "$work/sales-login.headers" -c "$work/sales.cookies" -H "Host: $host" -H "X-Forwarded-Proto: $forwarded_proto" -H 'content-type: application/json' --data-binary "@$work/sales-login.json" "$base_url/api/auth/login")
assert_status AUTHENTICATED_ADMIN_LOGIN 200 "$admin_login" POST /api/auth/login ADMIN SYNTHETIC_TENANT_A CORRECT_HOST_NO_ORIGIN false true
assert_status AUTHENTICATED_SALES_LOGIN 200 "$sales_login" POST /api/auth/login SALES SYNTHETIC_TENANT_A CORRECT_HOST_NO_ORIGIN false true
admin_cookie=$(cookie_header "$work/admin-login.headers")
sales_cookie=$(cookie_header "$work/sales-login.headers")
[ -n "$admin_cookie" ] && [ -n "$sales_cookie" ] || { printf '%s\n' 'securityBoundaryHarness=FAIL sessionCookieMissing=true secretValuesPrinted=false' >&2; exit 1; }

unauth=$(status "$work/unauth.body" "$work/unauth.headers" -H "Host: $host" -H "X-Forwarded-Proto: $forwarded_proto" "$base_url/api/admin")
sales=$(status "$work/sales.body" "$work/sales.headers" -H "Cookie: $sales_cookie" -H "Host: $host" -H "X-Forwarded-Proto: $forwarded_proto" "$base_url/api/admin")
admin=$(status "$work/admin.body" "$work/admin.headers" -H "Cookie: $admin_cookie" -H "Host: $host" -H "X-Forwarded-Proto: $forwarded_proto" "$base_url/api/admin")
assert_status UNAUTHENTICATED_ADMIN_API_DENIED 401 "$unauth" GET /api/admin UNAUTHENTICATED NONE CORRECT_HOST_NO_ORIGIN false true
assert_status SALES_ADMIN_API_DENIED 403 "$sales" GET /api/admin SALES SYNTHETIC_TENANT_A CORRECT_HOST_NO_ORIGIN false true
assert_status ADMIN_ADMIN_API_ALLOWED 200 "$admin" GET /api/admin ADMIN SYNTHETIC_TENANT_A CORRECT_HOST_NO_ORIGIN false true

MARKETCLAW_TARGET="$work/studio.json" node - <<'NODE'
const fs = require("node:fs");
fs.writeFileSync(process.env.MARKETCLAW_TARGET, JSON.stringify({
  command: "create_candidate",
  projectId: "synthetic-missing-project",
  name: "must-not-create",
  knowledgeRefs: ["must-not-read.md"]
}), { mode: 0o600 });
NODE
studio_origin=$(status "$work/studio-origin.body" "$work/studio-origin.headers" -H "Cookie: $admin_cookie" -H "Host: $host" -H "X-Forwarded-Proto: $forwarded_proto" -H "Origin: $origin" -H 'content-type: application/json' --data-binary "@$work/studio.json" "$base_url/api/businesspack-studio")
studio_origin_code=$(json_code "$work/studio-origin.body")
assert_status STUDIO_FIXTURE_DENIED_CORRECT_ORIGIN 400 "$studio_origin" POST /api/businesspack-studio ADMIN SYNTHETIC_TENANT_A CORRECT_HOST_AND_ORIGIN false true
[ "$studio_origin_code" = STUDIO_TEST_HARNESS_ONLY ] || { printf 'securityBoundaryHarness=FAIL assertion=STUDIO_FIXTURE_DENIED_CORRECT_ORIGIN expected_error_code=STUDIO_TEST_HARNESS_ONLY actual_error_code=%s\n' "$studio_origin_code" >&2; exit 1; }

studio_no_origin=$(status "$work/studio-no-origin.body" "$work/studio-no-origin.headers" -H "Cookie: $admin_cookie" -H "Host: $host" -H "X-Forwarded-Proto: $forwarded_proto" -H 'content-type: application/json' --data-binary "@$work/studio.json" "$base_url/api/businesspack-studio")
studio_no_origin_code=$(json_code "$work/studio-no-origin.body")
assert_status STUDIO_FIXTURE_DENIED_SERVER_CALL 400 "$studio_no_origin" POST /api/businesspack-studio ADMIN SYNTHETIC_TENANT_A CORRECT_HOST_NO_ORIGIN false true
[ "$studio_no_origin_code" = STUDIO_TEST_HARNESS_ONLY ] || { printf 'securityBoundaryHarness=FAIL assertion=STUDIO_FIXTURE_DENIED_SERVER_CALL expected_error_code=STUDIO_TEST_HARNESS_ONLY actual_error_code=%s\n' "$studio_no_origin_code" >&2; exit 1; }

same=$(status "$work/same.body" "$work/same.headers" -H "Cookie: $sales_cookie" -H "Host: $host" -H "X-Forwarded-Proto: $forwarded_proto" "$base_url/api/state?businessPackId=$pack_a")
cross=$(status "$work/cross.body" "$work/cross.headers" -H "Cookie: $sales_cookie" -H "Host: $host" -H "X-Forwarded-Proto: $forwarded_proto" "$base_url/api/state?businessPackId=$pack_b")
cross_code=$(json_code "$work/cross.body")
assert_status SAME_TENANT_STATE_ALLOWED 200 "$same" GET /api/state SALES SYNTHETIC_TENANT_A CORRECT_HOST_NO_ORIGIN false true
MARKETCLAW_BODY="$work/same.body" MARKETCLAW_OWN="$customer_a" MARKETCLAW_FOREIGN="$customer_b" node -e 'const s=require("node:fs").readFileSync(process.env.MARKETCLAW_BODY,"utf8");if(!s.includes(process.env.MARKETCLAW_OWN)||s.includes(process.env.MARKETCLAW_FOREIGN))process.exit(1)'
assert_status CROSS_TENANT_STATE_HIDDEN 404 "$cross" GET /api/state SALES SYNTHETIC_TENANT_B CORRECT_HOST_NO_ORIGIN false true
[ "$cross_code" = RESOURCE_NOT_FOUND ] || { printf 'securityBoundaryHarness=FAIL assertion=CROSS_TENANT_STATE_HIDDEN expected_error_code=RESOURCE_NOT_FOUND actual_error_code=%s\n' "$cross_code" >&2; exit 1; }

MARKETCLAW_TARGET="$work/draft.json" MARKETCLAW_ENTERPRISE="rc13-$suffix-enterprise-a" MARKETCLAW_PACK="$pack_a" MARKETCLAW_CUSTOMER="$customer_a" node - <<'NODE'
const fs = require("node:fs");
fs.writeFileSync(process.env.MARKETCLAW_TARGET, JSON.stringify({ enterpriseId: process.env.MARKETCLAW_ENTERPRISE, businessPackId: process.env.MARKETCLAW_PACK, customerId: process.env.MARKETCLAW_CUSTOMER, channel: "wecom", conversationContext: "synthetic acceptance only", content: "Synthetic draft only; do not send." }), { mode: 0o600 });
NODE
draft=$(status "$work/draft.body" "$work/draft.headers" -H "Cookie: $sales_cookie" -H "Host: $host" -H "X-Forwarded-Proto: $forwarded_proto" -H 'content-type: application/json' --data-binary "@$work/draft.json" "$base_url/api/channel/draft")
assert_status MANUAL_SEND_BOUNDARY 200 "$draft" POST /api/channel/draft SALES SYNTHETIC_TENANT_A CORRECT_HOST_NO_ORIGIN false true
MARKETCLAW_BODY="$work/draft.body" node -e 'const b=JSON.parse(require("node:fs").readFileSync(process.env.MARKETCLAW_BODY));if(b.automaticSendEnabled!==false||b.remoteCallMade!==false)process.exit(1)'

if [ -n "$edge_url" ]; then
  edge_admin=$(status "$work/edge-admin.body" "$work/edge-admin.headers" -H "Cookie: $admin_cookie" -H "Host: $host" "${edge_url%/}/admin")
  edge_basic=false
  grep -Eiq '^WWW-Authenticate:[[:space:]]*Basic' "$work/edge-admin.headers" && edge_basic=true
  assert_status EDGE_ADMIN_BASIC_AUTH_EXPECTED 401 "$edge_admin" GET /admin ADMIN SYNTHETIC_TENANT_A PUBLIC_EDGE_NO_ORIGIN true false
  [ "$edge_basic" = true ] || { printf '%s\n' 'securityBoundaryHarness=FAIL assertion=EDGE_ADMIN_BASIC_AUTH_EXPECTED expected_error_code=NGINX_BASIC_AUTH_REQUIRED actual_error_code=NONE' >&2; exit 1; }
  printf '%s\n' 'security_assertion_name=EDGE_ADMIN_BASIC_AUTH_EXPECTED expected_error_code=NGINX_BASIC_AUTH_REQUIRED actual_error_code=NGINX_BASIC_AUTH_REQUIRED failure_reached_nginx=true failure_reached_rc13=false'
fi

printf '%s\n' 'securityBoundaryHarness=PASS applicationRoleBoundary=true tenantIsolation=true fixtureBoundary=true manualSendBoundary=true externalMessageSendAttempted=false secretValuesPrinted=false'
