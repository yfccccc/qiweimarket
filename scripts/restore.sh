#!/usr/bin/env sh
set -eu
test -n "${1:-}"
docker compose exec -T postgres psql -U marketclaw marketclaw_core < "$1"
