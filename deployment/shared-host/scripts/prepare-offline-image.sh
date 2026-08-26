#!/usr/bin/env sh
set -eu
. "$(dirname -- "$0")/common.sh"

output_dir=${1:-}
case "$output_dir" in /*) ;; *) printf '%s\n' 'usage: prepare-offline-image.sh <absolute-output-directory>' >&2; exit 2 ;; esac
for variable in MARKETCLAW_IMAGE MARKETCLAW_EXPECTED_COMMIT MARKETCLAW_EXPECTED_RELEASE_TAG; do require_value "$variable"; done
require_immutable_image MARKETCLAW_IMAGE
if [ "$dry_run" = true ]; then print_plan 'pull-with-timeout-and-retries,RepoDigest,OCI-labels,docker-save,sha256,manifest,optional-scp'; exit 0; fi

umask 077
mkdir -p "$output_dir"
pull_with_retry "$MARKETCLAW_IMAGE"
image_id=$(docker image inspect "$MARKETCLAW_IMAGE" --format '{{.Id}}')
labels=$(docker image inspect "$MARKETCLAW_IMAGE" --format '{{json .Config.Labels}}')
archive="$output_dir/marketclaw-rc8-image.tar"
manifest="$output_dir/marketclaw-rc8-image.manifest.json"
docker save -o "$archive" "$MARKETCLAW_IMAGE"
(cd "$output_dir" && sha256sum "$(basename "$archive")" > "$(basename "$archive").sha256")
node "$profile_dir/tools/offline-image-manifest.js" create "$manifest" "$archive" "$MARKETCLAW_IMAGE" "$MARKETCLAW_EXPECTED_COMMIT" "$MARKETCLAW_EXPECTED_RELEASE_TAG" "$image_id" "$labels"
node "$profile_dir/tools/offline-image-manifest.js" verify "$manifest" "$archive" "$MARKETCLAW_IMAGE" "$MARKETCLAW_EXPECTED_COMMIT" "$MARKETCLAW_EXPECTED_RELEASE_TAG"
if [ -n "${MARKETCLAW_OFFLINE_SCP_TARGET:-}" ]; then
  require_value MARKETCLAW_OFFLINE_SCP_DIRECTORY
  scp "$archive" "$archive.sha256" "$manifest" "$MARKETCLAW_OFFLINE_SCP_TARGET:$MARKETCLAW_OFFLINE_SCP_DIRECTORY/"
fi
printf 'offlineImagePrepared=PASS archiveSha256Verified=true RepoDigestVerified=true scpPerformed=%s\n' "$([ -n "${MARKETCLAW_OFFLINE_SCP_TARGET:-}" ] && printf true || printf false)"
