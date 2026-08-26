#!/usr/bin/env sh
set -eu
. "$(dirname -- "$0")/common.sh"

for variable in MARKETCLAW_EXPECTED_COMMIT MARKETCLAW_EXPECTED_RELEASE_TAG MARKETCLAW_IMAGE; do
  require_value "$variable"
done
require_immutable_image MARKETCLAW_IMAGE

if [ "$dry_run" = true ]; then
  print_plan 'container-health,loopback-internal-health,build-info,commit,tag,image-digest,migration-count'
  exit 0
fi

base_url=${MARKETCLAW_HEALTH_URL:-http://127.0.0.1:3210}
build_info=$(curl -fsS --max-time 15 "${base_url%/}/api/build-info")
printf '%s' "$build_info" | grep -Fq '"service":"marketclaw"'
printf '%s' "$build_info" | grep -Fq "\"commit\":\"$MARKETCLAW_EXPECTED_COMMIT\""
printf '%s' "$build_info" | grep -Fq "\"releaseTag\":\"$MARKETCLAW_EXPECTED_RELEASE_TAG\""
curl -fsS --max-time 10 "${base_url%/}/internal/health" >/dev/null
compose ps --status running app postgres caddy

repo_digests=$(docker image inspect "$MARKETCLAW_IMAGE" --format '{{json .RepoDigests}}')
expected_digest=${MARKETCLAW_IMAGE##*@}
printf '%s' "$repo_digests" | grep -Fq "$expected_digest"

migration_count=$(compose exec -T postgres sh -eu -c 'psql -At -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT count(*) FROM \"_prisma_migrations\" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL"')
if [ "$migration_count" != 9 ]; then
  printf 'migrationGate=FAIL expected=9 actual=%s\n' "$migration_count" >&2
  exit 1
fi

printf 'healthCheck=PASS commit=%s releaseTag=%s migrationCount=9 loopbackOnly=true\n' "$MARKETCLAW_EXPECTED_COMMIT" "$MARKETCLAW_EXPECTED_RELEASE_TAG"
