#!/usr/bin/env sh
set -eu
. "$(dirname -- "$0")/common.sh"

for variable in MARKETCLAW_RELEASE_ID MARKETCLAW_IMAGE MARKETCLAW_POSTGRES_IMAGE MARKETCLAW_CADDY_IMAGE MARKETCLAW_EXPECTED_COMMIT MARKETCLAW_EXPECTED_RELEASE_TAG; do
  require_value "$variable"
done
require_immutable_image MARKETCLAW_IMAGE
require_immutable_image MARKETCLAW_POSTGRES_IMAGE
require_immutable_image MARKETCLAW_CADDY_IMAGE

if ! printf '%s' "$MARKETCLAW_EXPECTED_COMMIT" | grep -Eq '^[0-9a-f]{40}$'; then
  printf '%s\n' 'MARKETCLAW_EXPECTED_COMMIT must be a full lowercase Git SHA' >&2
  exit 1
fi
if [ "$MARKETCLAW_EXPECTED_RELEASE_TAG" != "v1.0.0-rc7" ]; then
  printf '%s\n' 'shared-host RC7 deploy requires MARKETCLAW_EXPECTED_RELEASE_TAG=v1.0.0-rc7' >&2
  exit 1
fi

if [ "$dry_run" = true ]; then
  print_plan 'capacity-check,port-3210-check,compose-config,pull-digests,start-rc7-without-upstream-switch,loopback-health'
  exit 0
fi

capacity_gate
require_loopback_port_free
compose config --quiet
compose pull app postgres caddy
compose up -d --no-build app postgres caddy
"$profile_dir/scripts/health-check.sh"

printf 'deploy=PASS profile=SHARED_HOST_NGINX_COMPAT publicUpstreamChanged=false rc5Stopped=false\n'
