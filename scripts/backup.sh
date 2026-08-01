#!/usr/bin/env sh
set -eu
mkdir -p backups
docker compose exec -T postgres pg_dump -U marketclaw marketclaw_core > "backups/marketclaw-core-$(date +%Y%m%d%H%M%S).sql"
tar -czf "backups/storage-$(date +%Y%m%d%H%M%S).tar.gz" storage
