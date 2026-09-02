#!/usr/bin/env bash
set -Eeuo pipefail

script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
export MARKETCLAW_READONLY_EVIDENCE_DIR=${MARKETCLAW_CAPACITY_EVIDENCE_DIR:?MARKETCLAW_CAPACITY_EVIDENCE_DIR is required}
value=$(
  bash "$script_dir/sealed-readonly-query.sh" database-capacity FRESH_TOPOLOGY_SNAPSHOT_PRECONDITION
)
printf 'databaseCapacity=PASS availableConnections=%s readonly=true commandId=DB_CAPACITY_001_READONLY_QUERY\n' "$value"
