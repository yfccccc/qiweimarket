#!/usr/bin/env sh
set -eu
. "$(dirname -- "$0")/common.sh"

for variable in MARKETCLAW_RELEASE_TAG MARKETCLAW_IMAGE_DIGEST MARKETCLAW_EXPECTED_REVISION MARKETCLAW_IMAGE MARKETCLAW_SHARED_DATABASE_CONTAINER MARKETCLAW_CANDIDATE_PORT; do require_value "$variable"; done
require_release_contract
require_port_number MARKETCLAW_CANDIDATE_PORT
if [ "$dry_run" = true ]; then print_plan 'release-identity,public-health,protected-build-info,container-health,loopback-caddy,digest,shared-database,prisma-status,dynamic-migration-set'; exit 0; fi

base_url=${MARKETCLAW_HEALTH_URL:-http://127.0.0.1:$MARKETCLAW_CANDIDATE_PORT}
health=$(curl -fsS --max-time 15 "${base_url%/}/api/health")
printf '%s' "$health" | grep -Fq '"status":"ok"'
unauth_status=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 15 "${base_url%/}/api/build-info")
[ "$unauth_status" = 401 ]
curl -fsS --max-time 10 "${base_url%/}/internal/health" >/dev/null
compose ps --status running app caddy
verify_candidate_topology
verify_release_image_identity
source_database_container=$MARKETCLAW_SHARED_DATABASE_CONTAINER
prisma_migration_status
migration_temporary=$(mktemp -d "${TMPDIR:-/tmp}/marketclaw-migration-gate.XXXXXX")
trap 'rm -rf -- "$migration_temporary"' EXIT HUP INT TERM
expected_migrations="$migration_temporary/image-migrations.txt"
database_migrations="$migration_temporary/database-migrations.txt"
image_migration_names > "$expected_migrations"
database_migration_count_raw="$migration_temporary/database-migration-count.raw"
migration_count > "$database_migration_count_raw"
database_migration_count=$(tr -d '\r\n' < "$database_migration_count_raw")
database_migrations_raw="$migration_temporary/database-migrations.raw"
database_completed_migration_names > "$database_migrations_raw"
tr -d '\r' < "$database_migrations_raw" | LC_ALL=C sort > "$database_migrations"
status_counts=$(database_migration_exception_counts)
old_ifs=$IFS
IFS='|'
set -- $status_counts
IFS=$old_ifs
[ "$#" = 3 ] || { printf '%s\n' 'migrationGate=FAIL invalid-database-status-response' >&2; exit 1; }
validate_migration_sets "$expected_migrations" "$database_migrations" "$1" "$2" "$3"
count=$(wc -l < "$expected_migrations" | tr -d ' ')
[ "$database_migration_count" = "$(wc -l < "$database_migrations" | tr -d ' ')" ] || { printf '%s\n' 'migrationGate=FAIL database-count-and-name-set-size-mismatch' >&2; exit 1; }
printf 'healthCheck=PASS releaseTag=%s migrationCount=%s buildInfoProtected=true loopbackOnly=true\n' "$MARKETCLAW_RELEASE_TAG" "$count"
