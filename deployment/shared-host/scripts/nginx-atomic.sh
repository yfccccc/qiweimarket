#!/usr/bin/env sh
set -eu
. "$(dirname -- "$0")/common.sh"

action=${1:-}
for variable in MARKETCLAW_NGINX_VHOST_PATH MARKETCLAW_NGINX_UPSTREAM_PATH MARKETCLAW_NGINX_EVIDENCE_ROOT; do require_value "$variable"; done
require_marketclaw_path MARKETCLAW_NGINX_VHOST_PATH
require_marketclaw_path MARKETCLAW_NGINX_UPSTREAM_PATH
require_absolute_path MARKETCLAW_NGINX_EVIDENCE_ROOT

case "$action" in migrate|switch-rc8|rollback-rc5) ;; *) printf '%s\n' 'usage: nginx-atomic.sh migrate|switch-rc8|rollback-rc5' >&2; exit 2 ;; esac
if [ "$dry_run" = true ]; then print_plan "nginx-$action,exact-vhost-backup,atomic-install,nginx-test,failure-restore,controlled-reload"; exit 0; fi

umask 077
test -f "$MARKETCLAW_NGINX_VHOST_PATH"
evidence_dir="$MARKETCLAW_NGINX_EVIDENCE_ROOT/$(date -u +%Y%m%dT%H%M%SZ)-$action"
mkdir -p "$evidence_dir"
cp -p "$MARKETCLAW_NGINX_VHOST_PATH" "$evidence_dir/vhost.before"
if [ -f "$MARKETCLAW_NGINX_UPSTREAM_PATH" ]; then cp -p "$MARKETCLAW_NGINX_UPSTREAM_PATH" "$evidence_dir/upstream.before"; else : > "$evidence_dir/upstream.absent"; fi

restore_previous() {
  cp -p "$evidence_dir/vhost.before" "$MARKETCLAW_NGINX_VHOST_PATH"
  if [ -f "$evidence_dir/upstream.before" ]; then cp -p "$evidence_dir/upstream.before" "$MARKETCLAW_NGINX_UPSTREAM_PATH"; else rm -f -- "$MARKETCLAW_NGINX_UPSTREAM_PATH"; fi
  nginx -t >/dev/null 2>&1 || true
}
trap restore_previous HUP INT TERM

case "$action" in
  migrate)
    staged_vhost="$evidence_dir/vhost.staged"
    node "$profile_dir/tools/nginx-upstream-transform.js" "$MARKETCLAW_NGINX_VHOST_PATH" "$staged_vhost" "$MARKETCLAW_NGINX_UPSTREAM_PATH"
    cp "$profile_dir/nginx/upstream-rc5-rollback.conf" "$MARKETCLAW_NGINX_UPSTREAM_PATH.new"
    mv -f "$MARKETCLAW_NGINX_UPSTREAM_PATH.new" "$MARKETCLAW_NGINX_UPSTREAM_PATH"
    cp "$staged_vhost" "$MARKETCLAW_NGINX_VHOST_PATH.new"
    chown --reference="$evidence_dir/vhost.before" "$MARKETCLAW_NGINX_VHOST_PATH.new"
    chmod --reference="$evidence_dir/vhost.before" "$MARKETCLAW_NGINX_VHOST_PATH.new"
    mv -f "$MARKETCLAW_NGINX_VHOST_PATH.new" "$MARKETCLAW_NGINX_VHOST_PATH"
    ;;
  switch-rc8) cp "$profile_dir/nginx/upstream-rc8.conf" "$MARKETCLAW_NGINX_UPSTREAM_PATH.new"; mv -f "$MARKETCLAW_NGINX_UPSTREAM_PATH.new" "$MARKETCLAW_NGINX_UPSTREAM_PATH" ;;
  rollback-rc5) cp "$profile_dir/nginx/upstream-rc5-rollback.conf" "$MARKETCLAW_NGINX_UPSTREAM_PATH.new"; mv -f "$MARKETCLAW_NGINX_UPSTREAM_PATH.new" "$MARKETCLAW_NGINX_UPSTREAM_PATH" ;;
esac
if ! nginx -t; then restore_previous; printf 'nginxAtomic=FAIL action=%s restored=true\n' "$action" >&2; exit 1; fi
nginx -s reload
trap - HUP INT TERM
sha256sum "$evidence_dir"/* > "$evidence_dir/SHA256SUMS"
printf 'nginxAtomic=PASS action=%s otherVhostsModified=false\n' "$action"
