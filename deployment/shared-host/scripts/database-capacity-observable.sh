#!/usr/bin/env bash
set -Eeuo pipefail

script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
export MARKETCLAW_READONLY_EVIDENCE_DIR=${MARKETCLAW_CAPACITY_EVIDENCE_DIR:?MARKETCLAW_CAPACITY_EVIDENCE_DIR is required}
value=$(
  bash "$script_dir/sealed-readonly-query.sh" database-capacity FRESH_TOPOLOGY_SNAPSHOT_PRECONDITION
)
candidate_web_connections=2
migration_connections=2
fixture_connections=2
auxiliary_connections=2
safety_reserve_connections=5
required_connections=$((candidate_web_connections + migration_connections + fixture_connections + auxiliary_connections + safety_reserve_connections))
if (( value < required_connections )); then
  printf 'databaseCapacity=FAIL availableOrdinaryConnections=%s requiredConnections=%s candidateWebConnections=%s migrationConnections=%s fixtureConnections=%s auxiliaryConnections=%s safetyReserveConnections=%s readonly=true commandId=DB_CAPACITY_001_READONLY_QUERY\n' \
    "$value" "$required_connections" "$candidate_web_connections" "$migration_connections" "$fixture_connections" "$auxiliary_connections" "$safety_reserve_connections" >&2
  exit 69
fi
printf 'databaseCapacity=PASS availableOrdinaryConnections=%s requiredConnections=%s candidateWebConnections=%s migrationConnections=%s fixtureConnections=%s auxiliaryConnections=%s safetyReserveConnections=%s readonly=true commandId=DB_CAPACITY_001_READONLY_QUERY\n' \
  "$value" "$required_connections" "$candidate_web_connections" "$migration_connections" "$fixture_connections" "$auxiliary_connections" "$safety_reserve_connections"
