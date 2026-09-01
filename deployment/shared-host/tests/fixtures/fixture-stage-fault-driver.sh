#!/usr/bin/env bash
set -Eeuo pipefail

stage_id=$1
command_id=$2
root=${MARKETCLAW_FAULT_DRIVER_ROOT:?MARKETCLAW_FAULT_DRIVER_ROOT is required}
primary_id=${MARKETCLAW_INJECT_PRIMARY_ID:-}
cleanup_id=${MARKETCLAW_INJECT_CLEANUP_ID:-}
injected_exit=${MARKETCLAW_INJECT_EXIT_CODE:-42}
mode=${MARKETCLAW_INJECT_MODE:-nonzero}

mkdir -p "$root/executed"
: > "$root/executed/$command_id"
printf '%s\n' "$command_id" >> "$root/order.log"

if [[ $command_id == "$primary_id" || $command_id == "$cleanup_id" ]]; then
  printf 'password=%s token=%s Cookie: session=%s Authorization: Bearer %s database=%s://user:%s@example.invalid/db\n' \
    "${MARKETCLAW_FIXTURE_BASIC_PASSWORD:-synthetic}" \
    "${MARKETCLAW_FIXTURE_ADMIN_PASSWORD:-synthetic}" \
    "${MARKETCLAW_FIXTURE_SALES_PASSWORD:-synthetic}" \
    "${MARKETCLAW_FIXTURE_OTHER_PASSWORD:-synthetic}" \
    'postgresql' \
    "${MARKETCLAW_FIXTURE_BASIC_PASSWORD:-synthetic}" >&2
  if [[ $mode == command-not-found ]]; then
    marketclaw_deliberately_missing_command
  fi
  exit "$injected_exit"
fi

printf 'faultDriver=PASS stageId=%s commandId=%s\n' "$stage_id" "$command_id"
