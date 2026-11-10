#!/usr/bin/env sh
set -eu
umask 077

[ "$#" -eq 2 ] || exit 2
action=$1
backup=$2
profile=/opt/marketclaw/release-runner/production.env
old_image=sha256:1bcf6b55372aa617b166dc7ed99756233b325f186482e677f01d3ef054c76292
caddy_image=sha256:4c6e91c6ed0e2fa03efd5b44747b625fec79bc9cd06ac5235a779726618e530d

[ "$(cat /var/lib/cloud/data/instance-id)" = 665f5c30-fa77-4a19-90be-e078c3203a32 ]
[ "$(sha256sum "$profile" | cut -d ' ' -f 1)" = 4e063bc03785f0b535301f43d1850d48a6572afa76b35cdbfe5b51629966fd16 ]
[ "$(realpath "$backup")" = "$backup" ] && [ -d "$backup" ]
printf '%s\n' "$backup" | grep -Eq '^/opt/marketclaw/backups/1\.4\.33-54d0bf8-predeploy-[0-9]{8}T[0-9]{6}Z$'
. "$profile"
(cd "$backup" && sha256sum -c --status SHA256SUMS)
grep -Fxq "previousImage=$old_image" "$backup/manifest.txt"
grep -Fxq 'databaseRestoreVerified=true' "$backup/manifest.txt"
guard="$backup/rollback.Caddyfile"
override="$backup/rollback.compose.yml"

rollback_compose() {
  docker compose --env-file "$backup/rollback.env" -f "$MC_ACTIVE_ROOT/compose.yml" -f "$MC_ACTIVE_ROOT/compose.network.yml" -f "$override" "$@"
}

verify_compose() {
  rollback_compose config --format json | node -e '
    const assert = require("node:assert/strict");
    const config = JSON.parse(require("fs").readFileSync(0, "utf8"));
    const [image, file, port] = process.argv.slice(1);
    assert.equal(config.services.app.image, image);
    assert.equal((config.services.app.ports || []).length, 0);
    const mounts = config.services.caddy.volumes.filter(v => v.target === "/etc/caddy/Caddyfile");
    assert.equal(mounts.length, 1);
    assert.equal(mounts[0].source, file);
    assert.equal(mounts[0].read_only, true);
    const ports = config.services.caddy.ports;
    assert.equal(ports.length, 1);
    assert.equal(ports[0].host_ip, "127.0.0.1");
    assert.equal(String(ports[0].published), port);
    assert.equal(ports[0].target, 80);
  ' "$old_image" "$guard" "$MC_ACTIVE_PORT"
}

case "$action" in
  prepare)
    [ "$(docker inspect "$MC_ACTIVE_APP" --format '{{.Image}}')" = "$old_image" ]
    [ "$(docker inspect "$MC_ACTIVE_CADDY" --format '{{.Image}}')" = "$caddy_image" ]
    source_file="$MC_ACTIVE_ROOT/Caddyfile"
    [ "$(sha256sum "$source_file" | cut -d ' ' -f 1)" = c347d6ff632b6d5d0348769d7d692208a7599d362bfcd900c897014603421d4d ]
    (set -C; awk '
      /^  reverse_proxy app:3000 \{/ {
        print "  @conversationWrite {"
        print "    path /api/conversations /api/conversations/*"
        print "    not method GET HEAD OPTIONS"
        print "  }"
        print "  respond @conversationWrite \"Conversation writes disabled during rollback\" 403"
        seen++
      }
      { print }
      END { if (seen != 1) exit 1 }
    ' "$source_file" > "$guard")
    (set -C; printf 'services:\n  caddy:\n    volumes:\n      - %s:/etc/caddy/Caddyfile:ro\n' "$guard" > "$override")
    verify_compose
    # Exercise the exact rollback configuration with the installed Caddy image.
    # The test has only loopback and cannot contact the app or production DB.
    docker run --rm --network none --memory 128m --pull never \
      -e MARKETCLAW_RELEASE_ID=v1.4.31 -v "$guard:/etc/caddy/Caddyfile:ro" \
      --entrypoint sh "$caddy_image" -eu -c '
        caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
        caddy run --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 &
        pid=$!
        trap "kill $pid" EXIT
        n=0
        until wget -q -O - http://127.0.0.1/internal/health | grep -q internal-caddy=ok; do
          n=$((n+1)); [ "$n" -lt 10 ]; sleep 1
        done
        for route in /api/conversations /api/conversations/release-probe/analyze /api/conversations/release-probe/extract-actions /api/%63onversations /api//conversations /api/conversations%2Frelease-probe%2Fanalyze /api/probe/../conversations; do
          response=$(wget -S -O /dev/null --post-data="{}" "http://127.0.0.1$route" 2>&1 || true)
          printf "%s\n" "$response" | grep -q "403 Forbidden"
        done
      '
    (cd "$backup"; set -C; sha256sum rollback.Caddyfile rollback.compose.yml > ROLLBACK-GUARD-SHA256SUMS)
    printf '%s\n' 'rollbackWriteGuard=PASS rollbackImage=v1.4.31 isolatedProbe=true'
    ;;
  restore)
    (cd "$backup" && sha256sum -c --status ROLLBACK-GUARD-SHA256SUMS)
    verify_compose
    # Stop the ingress before the old app can be restarted behind an unguarded proxy.
    if docker container inspect "$MC_ACTIVE_CADDY" >/dev/null 2>&1; then docker stop "$MC_ACTIVE_CADDY" >/dev/null; fi
    fail_closed() {
      rc=$?
      if [ "$rc" -ne 0 ]; then docker stop "$MC_ACTIVE_CADDY" >/dev/null 2>&1 || true; fi
    }
    trap fail_closed EXIT
    rollback_compose up -d --no-build --pull never --wait --wait-timeout 90 app caddy
    [ "$(docker inspect "$MC_ACTIVE_APP" --format '{{.Image}}')" = "$old_image" ]
    [ "$(docker inspect "$MC_ACTIVE_CADDY" --format '{{range .Mounts}}{{if eq .Destination "/etc/caddy/Caddyfile"}}{{.Source}}|{{.RW}}{{end}}{{end}}')" = "$guard|false" ]
    curl -fsS --max-time 15 -D - "$MC_PUBLIC_URL/api/health" |
      tr -d '\r' | grep -iq '^x-marketclaw-release: v1\.4\.31$'
    for route in /api/conversations /api/conversations/release-probe/analyze /api/conversations/release-probe/extract-actions; do
      [ "$(curl -sS --max-time 10 -o /dev/null -w '%{http_code}' -X POST --data '{}' "$MC_PUBLIC_URL$route")" = 403 ]
    done
    cp "$backup/rollback.env" /opt/marketclaw/release-runner/current-active.env
    trap - EXIT
    printf '%s\n' 'applicationRollback=PASS version=v1.4.31 conversationWrites=DENIED sourceDatabaseRestored=false'
    ;;
  *) exit 2 ;;
esac
