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
case "$action:${MARKETCLAW_DEPLOYMENT_PHASE-}" in
  migrate:predeploy|switch-candidate:candidate-started|switch-candidate:pre-cutover|rollback-verified:rollback|rollback-verified:post-rollback) ;;
  *) printf '%s\n' 'nginx action does not match deployment phase' >&2; exit 1 ;;
esac
verify_topology_vhost
if [ "$dry_run" = true ]; then print_plan "nginx-$action,sealed-topology,exact-vhost-backup,dynamic-upstream,nginx-test,failure-restore,controlled-reload"; exit 0; fi

# Production is already named. Historical inline conversion is not a fallback.
if [ "$action" = migrate ]; then
  verify_sealed_predeploy_topology
  printf '%s\n' 'nginxAtomic=PASS action=migrate alreadyNamed=true upstreamChanged=false'
  exit 0
fi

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

case "$action" in
  switch-candidate)
    verify_active_rollback_target
    require_container_healthy "$MARKETCLAW_OCCUPIED_DARK_CADDY_CONTAINER"
    require_loopback_binding "$MARKETCLAW_OCCUPIED_DARK_CADDY_CONTAINER" "$MARKETCLAW_OCCUPIED_DARK_PORT"
    verify_candidate_topology
    verify_topology_vhost
    write_upstream "$MARKETCLAW_CANDIDATE_PORT"
    result_phase=post-cutover
    result_port=$MARKETCLAW_CANDIDATE_PORT
    ;;
  rollback-verified)
    verify_active_rollback_target
    verify_topology_vhost
    write_upstream "$MARKETCLAW_ROLLBACK_PORT"
    result_phase=post-rollback
    result_port=$MARKETCLAW_ROLLBACK_PORT
    ;;
esac

if ! (verify_topology_vhost "$result_phase" "$result_port"); then restore_previous; printf 'nginxAtomic=FAIL action=%s topologyFailed=true restored=true\n' "$action" >&2; exit 1; fi
if ! nginx -t; then restore_previous; printf 'nginxAtomic=FAIL action=%s restored=true\n' "$action" >&2; exit 1; fi
if ! nginx -s reload; then restore_previous; printf 'nginxAtomic=FAIL action=%s reloadFailed=true restored=true\n' "$action" >&2; exit 1; fi
if ! (verify_topology_vhost "$result_phase" "$result_port"); then restore_previous; printf 'nginxAtomic=FAIL action=%s postReloadTopologyFailed=true restored=true\n' "$action" >&2; exit 1; fi
trap - HUP INT TERM
sha256sum "$evidence_dir"/* > "$evidence_dir/SHA256SUMS"
printf 'nginxAtomic=PASS action=%s activePort=%s rollbackPort=%s candidatePort=%s darkPort=%s otherVhostsModified=false nginxRestarted=false\n' "$action" "$result_port" "$MARKETCLAW_ROLLBACK_PORT" "$MARKETCLAW_CANDIDATE_PORT" "$MARKETCLAW_OCCUPIED_DARK_PORT"
