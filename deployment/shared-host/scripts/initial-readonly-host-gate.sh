#!/usr/bin/env sh
set -eu

# This sealed program is streamed to `sh -seu` over SSH stdin. It is never
# persisted on the target host and deliberately contains no database protocol.
command -v docker >/dev/null 2>&1
command -v ss >/dev/null 2>&1
command -v findmnt >/dev/null 2>&1
printf '%s\n' \
  'host_preflight_schema=1' \
  'docker_available=true' \
  'socket_probe_available=true' \
  'mount_probe_available=true'
