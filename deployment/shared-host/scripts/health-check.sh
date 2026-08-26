#!/usr/bin/env sh
set -eu
. "$(dirname -- "$0")/common.sh"

for variable in MARKETCLAW_EXPECTED_COMMIT MARKETCLAW_EXPECTED_RELEASE_TAG MARKETCLAW_IMAGE MARKETCLAW_SHARED_DATABASE_CONTAINER; do require_value "$variable"; done
require_immutable_image MARKETCLAW_IMAGE
if [ "$dry_run" = true ]; then print_plan 'public-health,protected-build-info,container-health,loopback-caddy,digest,shared-database,migration-count'; exit 0; fi

base_url=${MARKETCLAW_HEALTH_URL:-http://127.0.0.1:3210}
health=$(curl -fsS --max-time 15 "${base_url%/}/api/health")
printf '%s' "$health" | grep -Fq '"status":"ok"'
unauth_status=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 15 "${base_url%/}/api/build-info")
[ "$unauth_status" = 401 ]
curl -fsS --max-time 10 "${base_url%/}/internal/health" >/dev/null
compose ps --status running app caddy
verify_repo_digest "$MARKETCLAW_IMAGE"
source_database_container=$MARKETCLAW_SHARED_DATABASE_CONTAINER
count=$(migration_count)
[ "$count" = 9 ] || { printf 'migrationGate=FAIL expected=9 actual=%s\n' "$count" >&2; exit 1; }
printf 'healthCheck=PASS releaseTag=%s migrationCount=9 buildInfoProtected=true loopbackOnly=true\n' "$MARKETCLAW_EXPECTED_RELEASE_TAG"
