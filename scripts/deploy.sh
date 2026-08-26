#!/usr/bin/env sh
set -eu
: "${MARKETCLAW_RELEASE_ID:?MARKETCLAW_RELEASE_ID is required}"
: "${MARKETCLAW_IMAGE:?MARKETCLAW_IMAGE must be an immutable release image}"
: "${MARKETCLAW_POSTGRES_IMAGE:?MARKETCLAW_POSTGRES_IMAGE must be pinned by digest}"
: "${MARKETCLAW_CADDY_IMAGE:?MARKETCLAW_CADDY_IMAGE must be pinned by digest}"
: "${MARKETCLAW_PUBLIC_HOST:?MARKETCLAW_PUBLIC_HOST is required}"
: "${MARKETCLAW_EXPECTED_COMMIT:?MARKETCLAW_EXPECTED_COMMIT is required}"
: "${MARKETCLAW_EXPECTED_RELEASE_TAG:?MARKETCLAW_EXPECTED_RELEASE_TAG is required}"
: "${MARKETCLAW_SNAPSHOT_ID:?MARKETCLAW_SNAPSHOT_ID is required}"

repo_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$repo_dir"

require_immutable_image() {
  name="$1"
  reference="$2"
  if ! printf '%s' "$reference" | grep -Eq '@sha256:[0-9a-f]{64}$'; then
    printf '%s\n' "$name must be an immutable lowercase sha256 image reference" >&2
    exit 1
  fi
}

require_immutable_image MARKETCLAW_IMAGE "$MARKETCLAW_IMAGE"
require_immutable_image MARKETCLAW_POSTGRES_IMAGE "$MARKETCLAW_POSTGRES_IMAGE"
require_immutable_image MARKETCLAW_CADDY_IMAGE "$MARKETCLAW_CADDY_IMAGE"

if ! printf '%s' "$MARKETCLAW_EXPECTED_COMMIT" | grep -Eq '^[0-9a-f]{40}$'; then
  printf '%s\n' 'MARKETCLAW_EXPECTED_COMMIT must be a full lowercase Git SHA' >&2
  exit 1
fi

snapshot_dir="backups/$MARKETCLAW_SNAPSHOT_ID"
test -d "$snapshot_dir"
(
  cd "$snapshot_dir"
  sha256sum -c SHA256SUMS
)

docker compose -f compose.yml config --quiet
docker compose -f compose.yml pull app caddy postgres
docker compose -f compose.yml up -d --no-build
"$repo_dir/scripts/health-check.sh"
