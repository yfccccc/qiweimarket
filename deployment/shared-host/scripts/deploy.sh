#!/usr/bin/env sh
set -eu
. "$(dirname -- "$0")/common.sh"

for variable in MARKETCLAW_RELEASE_ID MARKETCLAW_IMAGE MARKETCLAW_CADDY_IMAGE MARKETCLAW_EXPECTED_COMMIT MARKETCLAW_EXPECTED_RELEASE_TAG; do require_value "$variable"; done
require_immutable_image MARKETCLAW_IMAGE
require_immutable_image MARKETCLAW_CADDY_IMAGE
printf '%s' "$MARKETCLAW_EXPECTED_COMMIT" | grep -Eq '^[0-9a-f]{40}$' || { printf '%s\n' 'expected commit must be a full lowercase SHA' >&2; exit 1; }
[ "$MARKETCLAW_EXPECTED_RELEASE_TAG" = v1.0.0-rc8 ] || { printf '%s\n' 'RC8 tag is required' >&2; exit 1; }
image_source=${MARKETCLAW_IMAGE_SOURCE:-direct}
case "$image_source" in direct|offline) ;; *) printf '%s\n' 'MARKETCLAW_IMAGE_SOURCE must be direct or offline' >&2; exit 1 ;; esac

if [ "$dry_run" = true ]; then
  print_plan "capacity,port-3210,shared-db-topology,compose-config,image-$image_source,digest-and-label-verification,start-app-caddy,health,no-upstream-switch"
  exit 0
fi

capacity_gate
require_loopback_port_free
require_shared_database_topology
compose config --quiet
case "$image_source" in
  direct)
    pull_with_retry "$MARKETCLAW_IMAGE"
    pull_with_retry "$MARKETCLAW_CADDY_IMAGE"
    ;;
  offline)
    for variable in MARKETCLAW_OFFLINE_IMAGE_ARCHIVE MARKETCLAW_OFFLINE_IMAGE_SHA256 MARKETCLAW_OFFLINE_IMAGE_MANIFEST; do require_absolute_path "$variable"; done
    archive_directory=$(dirname "$MARKETCLAW_OFFLINE_IMAGE_ARCHIVE")
    (cd "$archive_directory" && sha256sum -c "$(basename "$MARKETCLAW_OFFLINE_IMAGE_SHA256")")
    node "$profile_dir/tools/offline-image-manifest.js" verify "$MARKETCLAW_OFFLINE_IMAGE_MANIFEST" "$MARKETCLAW_OFFLINE_IMAGE_ARCHIVE" "$MARKETCLAW_IMAGE" "$MARKETCLAW_EXPECTED_COMMIT" "$MARKETCLAW_EXPECTED_RELEASE_TAG"
    docker load -i "$MARKETCLAW_OFFLINE_IMAGE_ARCHIVE"
    verify_repo_digest "$MARKETCLAW_IMAGE"
    [ "${MARKETCLAW_OFFLINE_DELETE_AFTER_LOAD:-false}" = true ] || { printf '%s\n' 'offline transfer cleanup confirmation is required' >&2; exit 1; }
    cleanup_offline_transfer=true
    ;;
esac
verify_repo_digest "$MARKETCLAW_IMAGE"
verify_repo_digest "$MARKETCLAW_CADDY_IMAGE"
revision=$(docker image inspect "$MARKETCLAW_IMAGE" --format '{{index .Config.Labels "org.opencontainers.image.revision"}}')
version=$(docker image inspect "$MARKETCLAW_IMAGE" --format '{{index .Config.Labels "org.opencontainers.image.version"}}')
[ "$revision" = "$MARKETCLAW_EXPECTED_COMMIT" ] && [ "$version" = "$MARKETCLAW_EXPECTED_RELEASE_TAG" ]
if [ "${cleanup_offline_transfer:-false}" = true ]; then rm -f -- "$MARKETCLAW_OFFLINE_IMAGE_ARCHIVE" "$MARKETCLAW_OFFLINE_IMAGE_SHA256" "$MARKETCLAW_OFFLINE_IMAGE_MANIFEST"; fi
compose up -d --no-build app caddy
"$profile_dir/scripts/health-check.sh"
printf 'deploy=PASS profile=SHARED_HOST_NGINX_COMPAT imageSource=%s publicUpstreamChanged=false rc5Stopped=false secondWritableDatabaseCreated=false\n' "$image_source"
