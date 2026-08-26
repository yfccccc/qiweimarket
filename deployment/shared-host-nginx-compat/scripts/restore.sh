#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

[[ "${EUID:-$(id -u)}" == 0 ]] || { echo 'root is required' >&2; exit 2; }
profile_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
target_vhost=/www/server/panel/vhost/nginx/market.zhengmu.cn.conf
nginx_bin=/www/server/nginx/sbin/nginx
nginx_conf=/www/server/nginx/conf/nginx.conf
snapshot="${2:-}"
compose=(docker compose --project-directory "$profile_dir" -f "$profile_dir/compose.yml")

verify() {
  [[ "$snapshot" == /opt/marketclaw-shared-host/backup/rc6/* && -d "$snapshot" && ! -L "$snapshot" ]] || { echo 'invalid snapshot path' >&2; exit 3; }
  [[ -f "$snapshot/SNAPSHOT_VERIFIED" ]] || { echo 'snapshot marker missing' >&2; exit 3; }
  (cd "$snapshot" && sha256sum -c market.zhengmu.cn.conf.sha256 database.dump.sha256 >/dev/null)
  "${compose[@]}" exec -T postgres pg_restore --list < "$snapshot/database.dump" >/dev/null
  rollback_image="$(cat "$snapshot/current-image.txt")"
  [[ "$rollback_image" =~ @sha256:[0-9a-f]{64}$ ]] || { echo 'rollback image is not immutable' >&2; exit 4; }
  docker image inspect "$rollback_image" >/dev/null
  [[ "$(tr -d '[:space:]' < "$snapshot/migration-count.txt")" == 9 ]] || { echo 'snapshot migration count mismatch' >&2; exit 4; }
  echo 'ROLLBACK_VERIFY=PASS vhost=true database=true image=true migrationCount=9'
}

case "${1:-}" in
  verify) verify ;;
  apply-vhost-and-app)
    [[ "${3:-}" == RESTORE_MARKETCLAW_RC5 ]] || { echo 'explicit rollback token required' >&2; exit 5; }
    verify
    install -m 0644 "$snapshot/market.zhengmu.cn.conf" "$target_vhost"
    "$nginx_bin" -t -c "$nginx_conf"
    "$nginx_bin" -s reload -c "$nginx_conf"
    export MARKETCLAW_IMAGE="$(cat "$snapshot/current-image.txt")"
    "${compose[@]}" up -d --no-deps --no-build app
    curl -fsS --max-time 20 http://127.0.0.1:3202/login >/dev/null
    echo 'ROLLBACK_APPLY=PASS databaseRestored=false'
    ;;
  *) echo 'usage: restore.sh {verify|apply-vhost-and-app} SNAPSHOT [RESTORE_MARKETCLAW_RC5]' >&2; exit 2 ;;
esac
