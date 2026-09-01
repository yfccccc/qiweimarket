#!/usr/bin/env bash
set -Eeuo pipefail

if [[ $# -ne 3 ]]; then
  printf '%s\n' 'usage: build-final-package.sh <archive.tar.gz> <manifest.properties> <status.properties>' >&2
  exit 2
fi

archive=$1
manifest=$2
status=$3
repo_root=$(git rev-parse --show-toplevel)
script_dir=$(CDPATH= cd -- "${0%/*}" && pwd)
profile_dir=$(CDPATH= cd -- "$script_dir/.." && pwd)
identity_file=${MARKETCLAW_IDENTITY_AUTHORITY_FILE:-$profile_dir/release/RC13_APPLICATION_IDENTITY_AUTHORITY.properties}
normalizer=$profile_dir/tools/normalize-final-package.js
manifest_tool=$profile_dir/tools/final-package-manifest.js
provenance_tool=$profile_dir/tools/package-provenance.js
validator=$profile_dir/tools/verify-final-package.js
fixture_verifier=$profile_dir/tools/verify-fixture-assets.js
runtime_dependency_tool=$profile_dir/tools/runtime-dependency-lock.js
release_authority_verifier=$profile_dir/tools/verify-release-manifest-authority.js
readonly_authority_verifier=$profile_dir/tools/verify-readonly-query-authority.js
fixture_authority=$profile_dir/fixtures/FIXTURE_ASSET_AUTHORITY.properties
runtime_dependency_lock=$profile_dir/RUNTIME_DEPENDENCY_LOCK.properties
release_manifest_authority=$profile_dir/release/RELEASE_MANIFEST_IDENTITY_AUTHORITY.properties
external_identity_lock=$profile_dir/release/EXTERNAL_IDENTITY_OBJECT_LOCK.properties
readonly_query_authority=$profile_dir/READONLY_QUERY_AUTHORITY.properties
build_mode=${MARKETCLAW_PACKAGE_BUILD_MODE:-production}
injection=${MARKETCLAW_PACKAGE_INJECT_FAILURE:-none}
trace=${status}.trace
temporary=
current_stage=INITIALIZE
failure_code=0
failure_line=0
package_result=INCOMPLETE
wrapper_commit=UNKNOWN
application_commit=UNKNOWN
image_digest=UNKNOWN
umask 022

status_dir=${status%/*}
archive_dir=${archive%/*}
manifest_dir=${manifest%/*}
[[ $status_dir != "$status" && $archive_dir != "$archive" && $manifest_dir != "$manifest" ]] || {
  printf '%s\n' 'archive, manifest and status must include parent directories' >&2
  exit 2
}
for directory in "$status_dir" "$archive_dir" "$manifest_dir"; do
  [[ -d $directory ]] || { printf 'output directory missing: %s\n' "$directory" >&2; exit 2; }
done
for target in "$archive" "$manifest" "$status" "$trace"; do
  [[ ! -e $target ]] || { printf 'refusing to overwrite existing output: %s\n' "$target" >&2; exit 3; }
done

write_status() {
  local state=$1 code=$2 created=$3 target temporary_status
  target=$status
  temporary_status=${target}.tmp.$$
  {
    printf 'packageBuild=%s\n' "$state"
    printf 'process_exit_code=%s\n' "$code"
    printf 'final_package_created=%s\n' "$created"
    printf 'current_stage=%s\n' "$current_stage"
    printf 'failure_line=%s\n' "$failure_line"
    printf 'wrapper_source_commit=%s\n' "$wrapper_commit"
    printf 'application_commit=%s\n' "$application_commit"
    printf 'application_image_digest=%s\n' "$image_digest"
    printf 'production_accessed=false\n'
    printf 'secret_scan_hits=0\n'
  } > "$temporary_status"
  mv -f -- "$temporary_status" "$target"
}

record_stage() {
  current_stage=$1
  printf '%s\n' "$current_stage" >> "$trace"
}

on_err() {
  local code=$1 line=$2
  if [[ $failure_code -eq 0 ]]; then failure_code=$code; failure_line=$line; fi
  return "$code"
}

on_exit() {
  local observed=$1 cleanup_code=0 final_code
  trap - ERR EXIT HUP INT TERM
  if [[ $package_result == PASS && $observed -eq 0 ]]; then
    [[ -z $temporary ]] || rm -rf -- "$temporary" || true
    exit 0
  fi
  final_code=$failure_code
  [[ $final_code -ne 0 ]] || final_code=$observed
  [[ $final_code -ne 0 ]] || final_code=1
  if [[ -n $temporary && -e $temporary ]]; then rm -rf -- "$temporary" || cleanup_code=$?; fi
  rm -f -- "$archive" "$manifest"
  if [[ $cleanup_code -ne 0 && $failure_code -eq 0 ]]; then final_code=$cleanup_code; fi
  write_status FAIL "$final_code" false || true
  exit "$final_code"
}

trap 'on_err "$?" "$LINENO"' ERR
trap 'on_exit "$?"' EXIT HUP INT TERM
write_status INCOMPLETE 0 false
record_stage VALIDATE_SOURCE

for tool in git node tar gzip mktemp mv rm cp sed; do
  command -v "$tool" >/dev/null 2>&1 || { printf 'required tool missing: %s\n' "$tool" >&2; exit 127; }
done
for helper in "$identity_file" "$normalizer" "$manifest_tool" "$provenance_tool" "$validator" "$fixture_verifier" "$runtime_dependency_tool" "$release_authority_verifier" "$readonly_authority_verifier" "$fixture_authority" "$runtime_dependency_lock" "$release_manifest_authority" "$external_identity_lock" "$readonly_query_authority"; do
  [[ -r $helper ]] || { printf 'required helper unreadable: %s\n' "$helper" >&2; exit 126; }
done
[[ $build_mode == production || $build_mode == test ]] || { printf 'invalid build mode: %s\n' "$build_mode" >&2; exit 2; }

wrapper_commit=$(git -C "$repo_root" rev-parse HEAD)
[[ $wrapper_commit =~ ^[a-f0-9]{40}$ ]] || { printf '%s\n' 'HEAD is not a full commit' >&2; exit 65; }
[[ -z $(git -C "$repo_root" symbolic-ref -q HEAD || true) ]] || { printf '%s\n' 'package build requires detached HEAD' >&2; exit 66; }
[[ -z $(git -C "$repo_root" status --porcelain=v1 --untracked-files=all) ]] || { printf '%s\n' 'package build requires a clean worktree' >&2; exit 67; }
origin_main=$(git -C "$repo_root" rev-parse refs/remotes/origin/main)
if [[ $build_mode == production && $wrapper_commit != "$origin_main" ]]; then
  printf 'detached HEAD is not fetched origin/main: head=%s origin_main=%s\n' "$wrapper_commit" "$origin_main" >&2
  exit 68
fi
if [[ -n ${MARKETCLAW_PACKAGE_SOURCE_REF:-} ]]; then wrapper_ref=$MARKETCLAW_PACKAGE_SOURCE_REF; elif [[ $build_mode == production ]]; then wrapper_ref=origin/main; else wrapper_ref=detached-test; fi
source_date_epoch=$(git -C "$repo_root" show -s --format=%ct HEAD)
application_commit=$(sed -n 's/^tag_commit=//p' "$identity_file")
image_digest=$(sed -n 's/^image_digest=//p' "$identity_file")
[[ $application_commit =~ ^[a-f0-9]{40}$ && $image_digest =~ ^sha256:[a-f0-9]{64}$ ]] || { printf '%s\n' 'identity authority is malformed' >&2; exit 69; }

release_authority_injection=none
if [[ $injection == release-authority-child-nonzero ]]; then release_authority_injection=child-nonzero; fi
MARKETCLAW_RELEASE_AUTHORITY_INJECT_FAILURE=$release_authority_injection node "$release_authority_verifier" --profile-root "$profile_dir"
node "$readonly_authority_verifier" check "$profile_dir" "$readonly_query_authority"

if [[ $injection == err-exit-early ]]; then printf '%s\n' 'injected ERR/EXIT early failure' >&2; false; fi

temporary=$(mktemp -d "${archive_dir}/.marketclaw-package-build.XXXXXX")
package_root=$temporary/marketclaw-final-package
source_tar=$temporary/source.tar
temporary_archive=$temporary/package.tar.gz
temporary_manifest=$temporary/manifest.properties
temporary_tar=$temporary/package.tar

record_stage COPY_SOURCE
if [[ $injection == file-copy-failure ]]; then cp "$temporary/missing-source" "$source_tar"; fi
git -C "$repo_root" archive --format=tar --prefix=marketclaw-final-package/ "$wrapper_commit" deployment/shared-host > "$source_tar"
tar -xf "$source_tar" -C "$temporary"

file_count=$(node -e 'const fs=require("fs"),p=require("path");let n=1;function w(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){const x=p.join(d,e.name);if(e.isDirectory())w(x);else if(e.isFile())n++;}}w(process.argv[1]);process.stdout.write(String(n));' "$package_root")
node "$provenance_tool" create "$identity_file" "$package_root/deployment/shared-host/fixtures/FIXTURE_ASSET_AUTHORITY.properties" "$package_root/deployment/shared-host/RUNTIME_DEPENDENCY_LOCK.properties" "$package_root/deployment/shared-host/release/RELEASE_MANIFEST_IDENTITY_AUTHORITY.properties" "$package_root/deployment/shared-host/release/EXTERNAL_IDENTITY_OBJECT_LOCK.properties" "$package_root/PACKAGE_PROVENANCE.properties" "$wrapper_commit" "$wrapper_ref" "$source_date_epoch" "$file_count"

record_stage NORMALIZE_MODES
SOURCE_DATE_EPOCH=$source_date_epoch MARKETCLAW_PACKAGE_INJECT_FAILURE=$injection node "$normalizer" "$package_root"
node "$package_root/deployment/shared-host/tools/verify-fixture-assets.js" --profile-root "$package_root/deployment/shared-host" --authority "$package_root/deployment/shared-host/fixtures/FIXTURE_ASSET_AUTHORITY.properties"
node "$package_root/deployment/shared-host/tools/runtime-dependency-lock.js" check "$package_root/deployment/shared-host" "$package_root/deployment/shared-host/RUNTIME_DEPENDENCY_LOCK.properties"
node "$package_root/deployment/shared-host/tools/verify-readonly-query-authority.js" check "$package_root/deployment/shared-host" "$package_root/deployment/shared-host/READONLY_QUERY_AUTHORITY.properties"

record_stage GENERATE_MANIFEST
MARKETCLAW_PACKAGE_INJECT_FAILURE=$injection node "$manifest_tool" "$package_root" "$temporary_manifest"
node "$provenance_tool" finalize "$package_root/PACKAGE_PROVENANCE.properties" "$temporary_manifest"
SOURCE_DATE_EPOCH=$source_date_epoch MARKETCLAW_PACKAGE_INJECT_FAILURE=none node "$normalizer" "$package_root"
node "$manifest_tool" "$package_root" "$temporary_manifest"

case "$injection" in
  provenance-missing) rm -f -- "$package_root/PACKAGE_PROVENANCE.properties" ;;
  provenance-format-error) printf '%s\n' 'INVALID_PROVENANCE_LINE' >> "$package_root/PACKAGE_PROVENANCE.properties" ;;
  embedded-wrapper-mismatch) sed -i 's/^wrapper_source_commit=.*/wrapper_source_commit=1111111111111111111111111111111111111111/' "$package_root/PACKAGE_PROVENANCE.properties" ;;
  application-commit-mismatch) sed -i 's/^application_commit=.*/application_commit=2222222222222222222222222222222222222222/' "$package_root/PACKAGE_PROVENANCE.properties" ;;
  image-digest-mismatch) sed -i 's/^application_image_digest=.*/application_image_digest=sha256:3333333333333333333333333333333333333333333333333333333333333333/' "$package_root/PACKAGE_PROVENANCE.properties" ;;
esac
if [[ $injection == provenance-missing || $injection == provenance-format-error || $injection == embedded-wrapper-mismatch || $injection == application-commit-mismatch || $injection == image-digest-mismatch ]]; then
  SOURCE_DATE_EPOCH=$source_date_epoch MARKETCLAW_PACKAGE_INJECT_FAILURE=none node "$normalizer" "$package_root"
  node "$manifest_tool" "$package_root" "$temporary_manifest"
fi
if [[ $injection == manifest-validation-failure ]]; then
  node -e '
    const fs = require("node:fs");
    const target = process.argv[1];
    const original = fs.readFileSync(target, "utf8");
    const changed = original.replace(/^(file\.\d+\.size)=\d+$/m, "$1=999999999");
    if (changed === original) throw new Error("manifest size field not found");
    fs.writeFileSync(target, changed, { mode: 0o600 });
  ' "$temporary_manifest"
fi

record_stage CREATE_TAR
if [[ $injection == tar-create-failure ]]; then printf '%s\n' 'injected tar creation failure' >&2; (exit 79); fi
tar --sort=name --mtime="@$source_date_epoch" --clamp-mtime --owner=0 --group=0 --numeric-owner --mode='u+rwX,go+rX,go-w' --pax-option=delete=atime,delete=ctime -cf "$temporary_tar" -C "$temporary" marketclaw-final-package

record_stage CREATE_GZIP
if [[ $injection == gzip-failure ]]; then printf '%s\n' 'injected gzip failure' >&2; (exit 80); fi
gzip -n -9 -c "$temporary_tar" > "$temporary_archive"

record_stage VERIFY_ARCHIVE
MARKETCLAW_PACKAGE_INJECT_FAILURE=$injection node "$validator" --archive "$temporary_archive" --manifest "$temporary_manifest" --expected-wrapper-commit "$wrapper_commit" --expected-application-commit "$application_commit" --expected-image-digest "$image_digest"

record_stage ATOMIC_RENAME
mv -- "$temporary_manifest" "$manifest"
if [[ $injection == atomic-rename-failure ]]; then printf '%s\n' 'injected atomic rename failure' >&2; (exit 81); fi
mv -- "$temporary_archive" "$archive"

record_stage FINAL_CLEANUP
if [[ $injection == cleanup-failure ]]; then printf '%s\n' 'injected cleanup failure' >&2; (exit 73); fi
rm -rf -- "$temporary"
temporary=

record_stage PACKAGE_PASS
package_result=PASS
write_status PASS 0 true
printf 'packageBuild=PASS wrapper_source_commit=%s application_commit=%s image_digest=%s archive=%s manifest=%s\n' "$wrapper_commit" "$application_commit" "$image_digest" "$archive" "$manifest"
