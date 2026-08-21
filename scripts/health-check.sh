#!/usr/bin/env sh
set -eu
: "${MARKETCLAW_HEALTH_URL:?MARKETCLAW_HEALTH_URL is required}"
curl -fsS --max-time 15 "${MARKETCLAW_HEALTH_URL}" >/dev/null
