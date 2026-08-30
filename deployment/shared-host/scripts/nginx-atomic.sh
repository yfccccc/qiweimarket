#!/usr/bin/env sh
set -eu
. "$(dirname -- "$0")/common.sh"

action=${1:-}
for variable in MARKETCLAW_NGINX_VHOST_PATH MARKETCLAW_NGINX_UPSTREAM_PATH MARKETCLAW_NGINX_EVIDENCE_ROOT; do require_value "$variable"; done
require_marketclaw_path MARKETCLAW_NGINX_VHOST_PATH
require_marketclaw_path MARKETCLAW_NGINX_UPSTREAM_PATH
require_absolute_path MARKETCLAW_NGINX_EVIDENCE_ROOT
require_topology_contract

case "$action" in migrate|switch-candidate|rollback-verified) ;; *) printf '%s\n' 'usage: nginx-atomic.sh migrate|switch-candidate|rollback-verified' >&2; exit 2 ;; esac
if [ "$dry_run" = true ]; then print_plan "nginx-$action,sealed-topology,exact-vhost-backup,dynamic-upstream,nginx-test,failure-restore,controlled-reload"; exit 0; fi

umask 077
test -f "$MARKETCLAW_NGINX_VHOST_PATH"
evidence_dir="$MARKETCLAW_NGINX_EVIDENCE_ROOT/$(date -u +%Y%m%dT%H%M%SZ)-$action"
mkdir -p "$evidence_dir"
cp -p "$MARKETCLAW_NGINX_VHOST_PATH" "$evidence_dir/vhost.before"
if [ -f "$MARKETCLAW_NGINX_UPSTREAM_PATH" ]; then cp -p "$MARKETCLAW_NGINX_UPSTREAM_PATH" "$evidence_dir/upstream.before"; else : > "$evidence_dir/upstream.absent"; fi

restore_previous() {
  cp -p "$evidence_dir/vhost.before" "$MARKETCLAW_NGINX_VHOST_PATH"
  if [ -f "$evidence_dir/upstream.before" ]; then cp -p "$evidence_dir/upstream.before" "$MARKETCLAW_NGINX_UPSTREAM_PATH"; else rm -f -- "$MARKETCLAW_NGINX_UPSTREAM_PATH"; fi
  if nginx -t >/dev/null 2>&1; then nginx -s reload >/dev/null 2>&1 || true; fi
}
trap restore_previous HUP INT TERM

write_upstream() {
  port=$1
  temporary="$MARKETCLAW_NGINX_UPSTREAM_PATH.new"
  printf 'upstream marketclaw_active {\n    server 127.0.0.1:%s;\n    keepalive 32;\n}\n' "$port" > "$temporary"
  chmod 600 "$temporary"
  mv -f "$temporary" "$MARKETCLAW_NGINX_UPSTREAM_PATH"
}

verify_named_vhost() {
  actual_sha=$(sha256sum "$MARKETCLAW_NGINX_VHOST_PATH" | awk '{print $1}')
  [ "$actual_sha" = "$MARKETCLAW_MIGRATED_VHOST_SHA256" ] || { printf 'nginxTopology=FAIL migratedVhostHashDrift expected=%s actual=%s\n' "$MARKETCLAW_MIGRATED_VHOST_SHA256" "$actual_sha" >&2; exit 1; }
  named_count=$(grep -Fc 'proxy_pass http://marketclaw_active;' "$MARKETCLAW_NGINX_VHOST_PATH" || true)
  include_count=$(grep -Fc "include $MARKETCLAW_NGINX_UPSTREAM_PATH;" "$MARKETCLAW_NGINX_VHOST_PATH" || true)
  [ "$named_count" = 22 ] && [ "$include_count" = 1 ] || { printf 'nginxTopology=FAIL named=%s include=%s\n' "$named_count" "$include_count" >&2; exit 1; }
}

verify_upstream_port() {
  expected_port=$1
  expected_count=$(grep -Ec "^[[:space:]]*server 127\\.0\\.0\\.1:$expected_port;[[:space:]]*$" "$MARKETCLAW_NGINX_UPSTREAM_PATH" || true)
  all_server_count=$(grep -Ec '^[[:space:]]*server ' "$MARKETCLAW_NGINX_UPSTREAM_PATH" || true)
  [ "$expected_count" = 1 ] && [ "$all_server_count" = 1 ] || { printf 'nginxTopology=FAIL expectedUpstreamPort=%s expectedCount=%s serverCount=%s\n' "$expected_port" "$expected_count" "$all_server_count" >&2; exit 1; }
}

case "$action" in
  migrate)
    verify_active_rollback_target
    require_container_healthy "$MARKETCLAW_OCCUPIED_DARK_CADDY_CONTAINER"
    require_loopback_binding "$MARKETCLAW_OCCUPIED_DARK_CADDY_CONTAINER" "$MARKETCLAW_OCCUPIED_DARK_PORT"
    verify_candidate_topology
    actual_before_sha=$(sha256sum "$MARKETCLAW_NGINX_VHOST_PATH" | awk '{print $1}')
    [ "$actual_before_sha" = "$MARKETCLAW_TOPOLOGY_VHOST_SHA256" ] || { printf 'nginxTopology=FAIL vhostHashDrift expected=%s actual=%s\n' "$MARKETCLAW_TOPOLOGY_VHOST_SHA256" "$actual_before_sha" >&2; exit 1; }
    staged_vhost="$evidence_dir/vhost.staged"
    node "$profile_dir/tools/nginx-upstream-transform.js" "$MARKETCLAW_NGINX_VHOST_PATH" "$staged_vhost" "$MARKETCLAW_NGINX_UPSTREAM_PATH" "$MARKETCLAW_ACTIVE_PORT"
    staged_sha=$(sha256sum "$staged_vhost" | awk '{print $1}')
    [ "$staged_sha" = "$MARKETCLAW_MIGRATED_VHOST_SHA256" ] || { printf 'nginxTopology=FAIL stagedVhostHashMismatch expected=%s actual=%s\n' "$MARKETCLAW_MIGRATED_VHOST_SHA256" "$staged_sha" >&2; exit 1; }
    write_upstream "$MARKETCLAW_ACTIVE_PORT"
    cp "$staged_vhost" "$MARKETCLAW_NGINX_VHOST_PATH.new"
    chown --reference="$evidence_dir/vhost.before" "$MARKETCLAW_NGINX_VHOST_PATH.new"
    chmod --reference="$evidence_dir/vhost.before" "$MARKETCLAW_NGINX_VHOST_PATH.new"
    mv -f "$MARKETCLAW_NGINX_VHOST_PATH.new" "$MARKETCLAW_NGINX_VHOST_PATH"
    ;;
  switch-candidate)
    verify_active_rollback_target
    require_container_healthy "$MARKETCLAW_OCCUPIED_DARK_CADDY_CONTAINER"
    require_loopback_binding "$MARKETCLAW_OCCUPIED_DARK_CADDY_CONTAINER" "$MARKETCLAW_OCCUPIED_DARK_PORT"
    verify_candidate_topology
    verify_named_vhost
    verify_upstream_port "$MARKETCLAW_ACTIVE_PORT"
    write_upstream "$MARKETCLAW_CANDIDATE_PORT"
    ;;
  rollback-verified)
    verify_active_rollback_target
    verify_named_vhost
    write_upstream "$MARKETCLAW_ROLLBACK_PORT"
    ;;
esac

if ! nginx -t; then restore_previous; printf 'nginxAtomic=FAIL action=%s restored=true\n' "$action" >&2; exit 1; fi
if ! nginx -s reload; then restore_previous; printf 'nginxAtomic=FAIL action=%s reloadFailed=true restored=true\n' "$action" >&2; exit 1; fi
verify_named_vhost
case "$action" in switch-candidate) verify_upstream_port "$MARKETCLAW_CANDIDATE_PORT" ;; *) verify_upstream_port "$MARKETCLAW_ROLLBACK_PORT" ;; esac
trap - HUP INT TERM
sha256sum "$evidence_dir"/* > "$evidence_dir/SHA256SUMS"
printf 'nginxAtomic=PASS action=%s activePort=%s rollbackPort=%s candidatePort=%s darkPort=%s otherVhostsModified=false nginxRestarted=false\n' "$action" "$MARKETCLAW_ACTIVE_PORT" "$MARKETCLAW_ROLLBACK_PORT" "$MARKETCLAW_CANDIDATE_PORT" "$MARKETCLAW_OCCUPIED_DARK_PORT"
