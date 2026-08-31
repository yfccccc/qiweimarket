#!/usr/bin/env bash
set -Euo pipefail

[[ $# -eq 3 ]] || { printf '%s\n' 'usage: build-final-package.sh <git-commit> <archive.tar.gz> <manifest.properties>' >&2; exit 2; }
commit=$1
archive=$2
manifest=$3
repo_root=$(git rev-parse --show-toplevel)
script_dir=$(CDPATH= cd -- "${0%/*}" && pwd)
manifest_tool=$script_dir/../tools/final-package-manifest.js
normalizer=$script_dir/../tools/normalize-final-package.js
umask 022

git cat-file -e "$commit^{commit}"
for helper in "$manifest_tool" "$normalizer"; do [[ -r $helper ]] || { printf 'packageBuild=FAIL target=%s reason=not-readable line=%s\n' "$helper" "$LINENO" >&2; exit 126; }; done
mkdir -p "${archive%/*}" "${manifest%/*}"
temporary=$(mktemp -d)
trap 'rm -rf -- "$temporary"' EXIT HUP INT TERM

git -C "$repo_root" archive --format=tar --prefix=marketclaw-final-package/ "$commit" deployment/shared-host > "$temporary/source.tar"
tar -xf "$temporary/source.tar" -C "$temporary"
node "$normalizer" "$temporary/marketclaw-final-package"
node "$manifest_tool" "$temporary/marketclaw-final-package" "$manifest"
tar --owner=0 --group=0 --numeric-owner --mode='u+rw,go+r,go-w' -czf "$archive" -C "$temporary" marketclaw-final-package
sha256sum "$archive" > "$archive.sha256"
printf 'packageBuild=PASS commit=%s archive=%s manifest=%s\n' "$commit" "$archive" "$manifest"
