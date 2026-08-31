#!/usr/bin/env bash
set -Euo pipefail

[[ $# -eq 3 ]] || { printf '%s\n' 'usage: build-final-package.sh <git-commit> <archive.tar.gz> <manifest.properties>' >&2; exit 2; }
commit=$1
archive=$2
manifest=$3
repo_root=$(git rev-parse --show-toplevel)
script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
manifest_tool=$script_dir/../tools/final-package-manifest.js
umask 022

git cat-file -e "$commit^{commit}"
[[ -r $manifest_tool ]] || { printf 'packageBuild=FAIL target=%s reason=not-readable line=%s\n' "$manifest_tool" "$LINENO" >&2; exit 126; }
mkdir -p "$(dirname -- "$archive")" "$(dirname -- "$manifest")"
temporary=$(mktemp -d)
trap 'rm -rf -- "$temporary"' EXIT HUP INT TERM

git -C "$repo_root" archive --format=tar --prefix=marketclaw-final-package/ "$commit" deployment/shared-host | gzip -n > "$archive"
tar -xzf "$archive" -C "$temporary"
node "$manifest_tool" "$temporary/marketclaw-final-package" "$manifest"
sha256sum "$archive" > "$archive.sha256"
printf 'packageBuild=PASS commit=%s archive=%s manifest=%s\n' "$commit" "$archive" "$manifest"
