#!/usr/bin/env sh

set -eu

profile_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
compose_file="$profile_dir/compose.yml"
project_name=${MARKETCLAW_COMPOSE_PROJECT_NAME:-marketclaw-rc7-shared-host}
dry_run=${MARKETCLAW_DRY_RUN:-false}

case "$dry_run" in
  true|false) ;;
  *) printf '%s\n' 'MARKETCLAW_DRY_RUN must be true or false' >&2; exit 1 ;;
esac

require_value() {
  variable_name=$1
  eval "variable_value=\${$variable_name:-}"
  if [ -z "$variable_value" ]; then
    printf '%s is required\n' "$variable_name" >&2
    exit 1
  fi
}

require_immutable_image() {
  variable_name=$1
  eval "reference=\${$variable_name:-}"
  if ! printf '%s' "$reference" | grep -Eq '@sha256:[0-9a-f]{64}$'; then
    printf '%s must be an immutable lowercase sha256 image reference\n' "$variable_name" >&2
    exit 1
  fi
  if printf '%s' "$reference" | grep -Eqi '(^|:)latest(@|$)'; then
    printf '%s may not use latest\n' "$variable_name" >&2
    exit 1
  fi
}

require_marketclaw_path() {
  variable_name=$1
  eval "target=\${$variable_name:-}"
  case "$target" in
    /*market.zhengmu.cn*|*/marketclaw/*) ;;
    *) printf '%s must resolve to the approved MarketClaw target path\n' "$variable_name" >&2; exit 1 ;;
  esac
}

compose() {
  docker compose --project-name "$project_name" --file "$compose_file" "$@"
}

print_plan() {
  printf 'DRY_RUN profile=SHARED_HOST_NGINX_COMPAT project=%s action=%s\n' "$project_name" "$1"
}

capacity_gate() {
  disk_line=$(df -Pk / | awk 'NR==2 {print $4 " " $5}')
  free_kb=$(printf '%s' "$disk_line" | awk '{print $1}')
  used_percent=$(printf '%s' "$disk_line" | awk '{gsub("%", "", $2); print $2}')
  if [ "$free_kb" -lt 35000000 ]; then
    printf 'capacityGate=FAIL reason=freeDiskBelow35GB freeKB=%s\n' "$free_kb" >&2
    exit 1
  fi
  if [ "$used_percent" -gt 70 ]; then
    printf 'capacityGate=FAIL reason=diskUseAbove70Percent usedPercent=%s\n' "$used_percent" >&2
    exit 1
  fi
  printf 'capacityGate=PASS freeKB=%s usedPercent=%s\n' "$free_kb" "$used_percent"
}

require_loopback_port_free() {
  if ss -ltn | awk '{print $4}' | grep -Eq '(^|\])127\.0\.0\.1:3210$|^127\.0\.0\.1:3210$'; then
    printf '%s\n' 'portGate=FAIL loopbackPort=3210 reason=alreadyInUse' >&2
    exit 1
  fi
  printf '%s\n' 'portGate=PASS loopbackPort=3210'
}
