#!/usr/bin/env bash
set -Eeuo pipefail

action=${1:-verify}
exec_root=${MARKETCLAW_PACKAGE_EXEC_ROOT:?MARKETCLAW_PACKAGE_EXEC_ROOT is required}
state_root=${MARKETCLAW_WINDOW_STATE_ROOT:?MARKETCLAW_WINDOW_STATE_ROOT is required}
allowed_exec_base=/opt/marketclaw/execution-packages
archive=${MARKETCLAW_PACKAGE_ARCHIVE:?MARKETCLAW_PACKAGE_ARCHIVE is required}
manifest=${MARKETCLAW_PACKAGE_MANIFEST:?MARKETCLAW_PACKAGE_MANIFEST is required}
expected_wrapper=${MARKETCLAW_EXPECTED_WRAPPER_COMMIT:?MARKETCLAW_EXPECTED_WRAPPER_COMMIT is required}
expected_application=${MARKETCLAW_EXPECTED_APPLICATION_COMMIT:?MARKETCLAW_EXPECTED_APPLICATION_COMMIT is required}
expected_digest=${MARKETCLAW_EXPECTED_IMAGE_DIGEST:?MARKETCLAW_EXPECTED_IMAGE_DIGEST is required}

fail() { printf 'executionRootContract=FAIL reason=%s\n' "$1" >&2; exit "${2:-1}"; }
canonical() { realpath -e -- "$1" 2>/dev/null || fail "realpath:$1"; }

reject_unsafe_path() {
  local value=$1 label=$2
  [[ $value == /* ]] || fail "$label:not-absolute"
  [[ /$value/ != */../* && /$value/ != */./* ]] || fail "$label:path-traversal"
}

reject_symlink_components() {
  local value=$1 current=/ component
  IFS=/ read -r -a parts <<< "${value#/}"
  for component in "${parts[@]}"; do
    [[ -n $component ]] || continue
    current=${current%/}/$component
    [[ ! -L $current ]] || fail "symlink-component:$current"
  done
}

mount_options() { findmnt -T "$1" -n -o OPTIONS 2>/dev/null || fail "mount-unresolved:$1"; }

require_root_owned_directory() {
  local value=$1 label=$2 expected_mode=${3:-}
  [[ -d $value ]] || fail "$label:not-directory"
  [[ $(stat -c '%u:%g' "$value") == 0:0 ]] || fail "$label:owner"
  local mode
  mode=$(stat -c '%a' "$value")
  (( (8#$mode & 8#022) == 0 )) || fail "$label:ordinary-user-writable"
  [[ -z $expected_mode || $mode == "$expected_mode" ]] || fail "$label:mode"
}

reject_unsafe_path "$exec_root" exec-root
reject_unsafe_path "$state_root" state-root
reject_unsafe_path "$allowed_exec_base" allowed-exec-base
reject_unsafe_path "$archive" archive
reject_unsafe_path "$manifest" manifest
reject_symlink_components "$exec_root"
reject_symlink_components "$state_root"
reject_symlink_components "$archive"
reject_symlink_components "$manifest"

exec_real=$(canonical "$exec_root")
state_real=$(canonical "$state_root")
base_real=$(canonical "$allowed_exec_base")
archive_real=$(canonical "$archive")
manifest_real=$(canonical "$manifest")
[[ $exec_real == "$base_real"/* ]] || fail exec-root:outside-allowed-base
[[ $state_real == /run/marketclaw-rc13-* ]] || fail state-root:outside-run-window
[[ $archive_real == "$exec_real"/* && $manifest_real == "$exec_real"/* ]] || fail package-authority:outside-exec-root

require_root_owned_directory "$base_real" allowed-exec-base
require_root_owned_directory "$exec_real" exec-root
require_root_owned_directory "$state_real" state-root 700

exec_options=$(mount_options "$exec_real")
state_options=$(mount_options "$state_real")
[[ ,$exec_options, != *,noexec,* ]] || fail exec-root:noexec
[[ ,$state_options, == *,noexec,* ]] || fail state-root:expected-noexec

package_root=$exec_real/marketclaw-final-package
[[ -d $package_root && ! -L $package_root ]] || fail package-root:missing-or-symlink
reject_symlink_components "$package_root"
if find "$state_real" -xdev -type f -perm /111 -print -quit | grep -q .; then fail state-root:executable-file; fi

verifier=$package_root/deployment/shared-host/tools/verify-final-package.js
[[ -f $verifier && ! -L $verifier ]] || fail package-verifier:missing
reject_symlink_components "$verifier"
node "$verifier" --archive "$archive_real" --manifest "$manifest_real" \
  --expected-wrapper-commit "$expected_wrapper" --expected-application-commit "$expected_application" \
  --expected-image-digest "$expected_digest" >/dev/null || fail package-authority:verification
manifest_verifier=$package_root/deployment/shared-host/tools/verify-final-package-manifest.js
[[ -f $manifest_verifier && ! -L $manifest_verifier ]] || fail extracted-manifest-verifier:missing
reject_symlink_components "$manifest_verifier"
node "$manifest_verifier" "$package_root" "$manifest_real" >/dev/null || fail extracted-package:manifest-verification

case "$action" in
  verify)
    umask 077
    temporary=$state_real/.EXECUTION_ROOT_VERIFIED.properties.$$
    {
      printf 'contract_version=1\npackage_exec_root=%s\nwindow_state_root=%s\n' "$exec_real" "$state_real"
      printf 'package_sha256=%s\n' "$(sha256sum "$archive_real" | awk '{print $1}')"
      printf 'manifest_sha256=%s\n' "$(sha256sum "$manifest_real" | awk '{print $1}')"
      printf 'exec_mount_noexec=false\nstate_mount_noexec=true\npackage_authority=PASS\n'
    } > "$temporary"
    mv -f -- "$temporary" "$state_real/EXECUTION_ROOT_VERIFIED.properties"
    printf 'executionRootContract=PASS packageExecRoot=%s windowStateRoot=%s execNoexec=false stateNoexec=true\n' "$exec_real" "$state_real"
    ;;
  check)
    attestation=$state_real/EXECUTION_ROOT_VERIFIED.properties
    [[ -f $attestation && ! -L $attestation ]] || fail attestation:missing
    grep -Fxq "package_exec_root=$exec_real" "$attestation" || fail attestation:exec-root
    grep -Fxq "window_state_root=$state_real" "$attestation" || fail attestation:state-root
    grep -Fxq 'package_authority=PASS' "$attestation" || fail attestation:authority
    printf 'executionRootContract=PASS mode=check\n'
    ;;
  *) fail action:invalid 2 ;;
esac
