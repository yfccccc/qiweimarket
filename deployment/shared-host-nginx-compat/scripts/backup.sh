#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

[[ "${EUID:-$(id -u)}" == 0 ]] || { echo 'root is required' >&2; exit 2; }
profile_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
target_vhost=/www/server/panel/vhost/nginx/market.zhengmu.cn.conf
expected_vhost=3bfedb8d34c7a5817d843a232365f79d99cbbf4e03a4547f82c971c60eedaae3
snapshot_root=/opt/marketclaw-shared-host/backup/rc6
snapshot="$snapshot_root/$(date -u +%Y%m%dT%H%M%SZ)"
compose=(docker compose --project-directory "$profile_dir" -f "$profile_dir/compose.yml")

[[ -f "$profile_dir/.env" && ! -L "$profile_dir/.env" ]] || { echo '.env is missing or unsafe' >&2; exit 3; }
set -a
# shellcheck disable=SC1091
source "$profile_dir/.env"
set +a
[[ "$(sha256sum "$target_vhost" | awk '{print $1}')" == "$expected_vhost" ]] || { echo 'target vhost is not the approved RC5 baseline' >&2; exit 4; }
[[ "$(df -B1 --output=avail /opt | tail -1 | tr -d ' ')" -ge $((4 * 1024 * 1024 * 1024)) ]] || { echo 'insufficient snapshot space' >&2; exit 5; }

install -d -m 0700 "$snapshot_root" "$snapshot"
install -m 0600 "$target_vhost" "$snapshot/market.zhengmu.cn.conf"
sha256sum "$snapshot/market.zhengmu.cn.conf" > "$snapshot/market.zhengmu.cn.conf.sha256"
docker inspect --format '{{.Config.Image}}' marketclaw-shared-host-internal-pilot-app-1 > "$snapshot/current-image.txt"
docker image inspect "$(cat "$snapshot/current-image.txt")" >/dev/null
"${compose[@]}" exec -T postgres sh -c 'pg_dump --format=custom --no-owner --no-acl -U "$POSTGRES_USER" "$POSTGRES_DB"' > "$snapshot/database.dump"
"${compose[@]}" exec -T postgres pg_restore --list < "$snapshot/database.dump" >/dev/null
"${compose[@]}" exec -T postgres sh -c 'psql -Atqc "select count(*) from \"_prisma_migrations\" where finished_at is not null and rolled_back_at is null" -U "$POSTGRES_USER" "$POSTGRES_DB"' > "$snapshot/migration-count.txt"
[[ "$(tr -d '[:space:]' < "$snapshot/migration-count.txt")" == 9 ]] || { echo 'production migration count is not 9' >&2; exit 6; }
sha256sum "$snapshot/database.dump" > "$snapshot/database.dump.sha256"
printf 'profile=SHARED_HOST_NGINX_COMPAT\ndomain=market.zhengmu.cn\ncreatedAt=%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$snapshot/manifest.txt"
touch "$snapshot/SNAPSHOT_VERIFIED"
chmod 0600 "$snapshot"/*
echo "SNAPSHOT_GATE=PASS snapshot=$snapshot migrationCount=9 vhostExact=true databaseReadable=true"
