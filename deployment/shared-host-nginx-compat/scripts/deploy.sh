#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

[[ "${EUID:-$(id -u)}" == 0 ]] || { echo 'root is required' >&2; exit 2; }
profile_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
target_vhost=/www/server/panel/vhost/nginx/market.zhengmu.cn.conf
nginx_bin=/www/server/nginx/sbin/nginx
nginx_conf=/www/server/nginx/conf/nginx.conf
input_vhost_sha=3bfedb8d34c7a5817d843a232365f79d99cbbf4e03a4547f82c971c60eedaae3
output_vhost_sha=b8909ab56103f6be7d026fd93f35e5a002768301cb5faab50c943fe7d064f881
compose=(docker compose --project-directory "$profile_dir" -f "$profile_dir/compose.yml")

[[ -f "$profile_dir/.env" && ! -L "$profile_dir/.env" ]] || { echo '.env is missing or unsafe' >&2; exit 3; }
set -a
# shellcheck disable=SC1091
source "$profile_dir/.env"
set +a

preflight() {
  : "${MARKETCLAW_IMAGE:?required}"
  : "${MARKETCLAW_EXPECTED_COMMIT:?required}"
  : "${MARKETCLAW_EXPECTED_RELEASE_TAG:?required}"
  : "${MARKETCLAW_EXPECTED_IMAGE_DIGEST:?required}"
  [[ "$MARKETCLAW_IMAGE" =~ ^ghcr\.io/yinuocheng123-cloud/marketclaw@sha256:[0-9a-f]{64}$ ]] || { echo 'app image must be immutable' >&2; exit 4; }
  [[ "$MARKETCLAW_IMAGE" == *@"$MARKETCLAW_EXPECTED_IMAGE_DIGEST" ]] || { echo 'image digest contract mismatch' >&2; exit 4; }
  [[ "$MARKETCLAW_EXPECTED_COMMIT" =~ ^[0-9a-f]{40}$ ]] || { echo 'invalid expected commit' >&2; exit 4; }
  [[ "$MARKETCLAW_EXPECTED_RELEASE_TAG" == v1.0.0-rc6 ]] || { echo 'release tag must be v1.0.0-rc6' >&2; exit 4; }
  [[ -f "$target_vhost" && ! -L "$target_vhost" ]] || { echo 'fixed target vhost missing or unsafe' >&2; exit 4; }
  current_sha="$(sha256sum "$target_vhost" | awk '{print $1}')"
  [[ "$current_sha" == "$input_vhost_sha" || "$current_sha" == "$output_vhost_sha" ]] || { echo 'target vhost differs from both approved states' >&2; exit 4; }
  [[ "$(grep -Ec '^[[:space:]]*server_name[[:space:]]+market\.zhengmu\.cn;' "$target_vhost")" == 2 ]] || { echo 'target server_name contract mismatch' >&2; exit 4; }
  "${compose[@]}" config --quiet
  [[ "$("${compose[@]}" config --services | sort | paste -sd, -)" == app,postgres ]] || { echo 'compose service boundary mismatch' >&2; exit 4; }
  echo "PREFLIGHT_GATE=PASS vhostSha=$current_sha services=app,postgres"
}

apply_entry_auth() {
  snapshot="${1:-}"
  [[ "$snapshot" == /opt/marketclaw-shared-host/backup/rc6/* && -f "$snapshot/SNAPSHOT_VERIFIED" ]] || { echo 'verified snapshot required' >&2; exit 5; }
  [[ -f "$snapshot/APP_AUTHORIZATION_VERIFIED" ]] || { echo 'application browser authorization marker required' >&2; exit 5; }
  [[ "$(sha256sum "$target_vhost" | awk '{print $1}')" == "$input_vhost_sha" ]] || { echo 'entry auth input hash mismatch' >&2; exit 5; }
  "$profile_dir/scripts/health-check.sh" direct
  temp="$(mktemp "$(dirname "$target_vhost")/.market.zhengmu.cn.rc6.XXXXXX")"
  rollback() {
    install -m 0644 "$snapshot/market.zhengmu.cn.conf" "$target_vhost"
    "$nginx_bin" -t -c "$nginx_conf" && "$nginx_bin" -s reload -c "$nginx_conf"
    rm -f "$temp"
  }
  trap rollback ERR INT TERM
  python3 - "$target_vhost" "$temp" <<'PY'
import sys
from pathlib import Path
source = Path(sys.argv[1]).read_text(encoding='utf-8')
lines = source.splitlines(keepends=True)
auth = [i for i, line in enumerate(lines) if line.lstrip().startswith('auth_basic ') and line.strip() != 'auth_basic off;']
users = [i for i, line in enumerate(lines) if line.lstrip().startswith('auth_basic_user_file ')]
if len(auth) != 1 or len(users) != 1 or users[0] != auth[0] + 1:
    raise SystemExit('unexpected Basic Auth directive shape')
indent = lines[auth[0]][:len(lines[auth[0]]) - len(lines[auth[0]].lstrip())]
lines[auth[0]] = indent + 'auth_basic off;\n'
del lines[users[0]]
Path(sys.argv[2]).write_text(''.join(lines), encoding='utf-8', newline='')
PY
  [[ "$(sha256sum "$temp" | awk '{print $1}')" == "$output_vhost_sha" ]] || { echo 'approved output hash mismatch' >&2; false; }
  [[ "$(grep -v '^[[:space:]]*#' "$profile_dir/nginx/market.zhengmu.cn.auth.conf" | sed '/^[[:space:]]*$/d')" == 'auth_basic off;' ]] || { echo 'tracked auth template mismatch' >&2; false; }
  install -m 0644 "$temp" "$target_vhost"
  "$nginx_bin" -t -c "$nginx_conf"
  "$nginx_bin" -s reload -c "$nginx_conf"
  "$profile_dir/scripts/health-check.sh" public
  trap - ERR INT TERM
  rm -f "$temp"
  echo 'ENTRY_AUTH_GATE=PASS domain=market.zhengmu.cn basicAuth=false otherVhostsModified=false'
}

case "${1:-}" in
  preflight) preflight ;;
  pull) preflight; "${compose[@]}" pull app ;;
  apply-app) preflight; "${compose[@]}" up -d --no-deps --no-build app ;;
  verify-app) preflight; "$profile_dir/scripts/health-check.sh" direct ;;
  apply-entry-auth) preflight; apply_entry_auth "${2:-}" ;;
  *) echo 'usage: deploy.sh {preflight|pull|apply-app|verify-app|apply-entry-auth SNAPSHOT}' >&2; exit 2 ;;
esac
