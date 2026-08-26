#!/usr/bin/env sh
set -eu

repo_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$repo_dir"

: "${MARKETCLAW_HEALTH_URL:?MARKETCLAW_HEALTH_URL is required}"
: "${MARKETCLAW_EXPECTED_COMMIT:?MARKETCLAW_EXPECTED_COMMIT is required}"
: "${MARKETCLAW_EXPECTED_RELEASE_TAG:?MARKETCLAW_EXPECTED_RELEASE_TAG is required}"

if ! printf '%s' "$MARKETCLAW_EXPECTED_COMMIT" | grep -Eq '^[0-9a-f]{40}$'; then
  printf '%s\n' 'MARKETCLAW_EXPECTED_COMMIT must be a full lowercase Git SHA' >&2
  exit 1
fi

base_url=${MARKETCLAW_HEALTH_URL%/}
build_info=$(curl -fsS --max-time 15 "$base_url/api/build-info")
printf '%s' "$build_info" | grep -Fq '"service":"marketclaw"'
printf '%s' "$build_info" | grep -Fq "\"commit\":\"$MARKETCLAW_EXPECTED_COMMIT\""
printf '%s' "$build_info" | grep -Fq "\"releaseTag\":\"$MARKETCLAW_EXPECTED_RELEASE_TAG\""
curl -fsS --max-time 15 "$base_url/login" >/dev/null
docker compose -f compose.yml ps --status running app postgres caddy

printf 'healthCheck=PASS commit=%s releaseTag=%s\n' \
  "$MARKETCLAW_EXPECTED_COMMIT" "$MARKETCLAW_EXPECTED_RELEASE_TAG"
