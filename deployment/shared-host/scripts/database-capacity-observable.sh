#!/usr/bin/env bash
set -Eeuo pipefail

stage_id=FRESH_TOPOLOGY_SNAPSHOT_PRECONDITION
command_id=DB_CAPACITY_001_READONLY_QUERY
command_label=database-capacity-readonly-stdin
script_name=$(basename "$0")
script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
sql_file=${MARKETCLAW_CAPACITY_SQL_FILE:-$script_dir/../sql/database-capacity-readonly.sql}
evidence_dir=${MARKETCLAW_CAPACITY_EVIDENCE_DIR:?MARKETCLAW_CAPACITY_EVIDENCE_DIR is required}
database_container=${MARKETCLAW_SHARED_DATABASE_CONTAINER:?MARKETCLAW_SHARED_DATABASE_CONTAINER is required}
record=$evidence_dir/${command_id}.json
stderr_redacted=$evidence_dir/${command_id}.stderr.redacted
line_number=0
completed=false

mkdir -p "$evidence_dir"
umask 077
stderr_raw=$(mktemp "$evidence_dir/.capacity-stderr.XXXXXX")
stdout_raw=$(mktemp "$evidence_dir/.capacity-stdout.XXXXXX")

redact() {
  sed -E \
    -e 's#(postgres(ql)?|mysql)://[^[:space:]]+#\1://[REDACTED]#Ig' \
    -e 's#((password|token|cookie|authorization|session)[=:][[:space:]]*)[^[:space:]]+#\1[REDACTED]#Ig' \
    "$stderr_raw" > "$stderr_redacted"
}

persist() {
  local exit_code=$1 state=$2 started_at=$3 completed_at=$4 stderr_sha
  redact
  stderr_sha=$(sha256sum "$stderr_redacted" | cut -d' ' -f1)
  local tmp=$record.tmp.$$
  printf '{"state":"%s","started_at":"%s","completed_at":"%s","stage_id":"%s","command_id":"%s","command_label":"%s","script_name":"%s","line_number":%s,"exit_code":%s,"pipeline_exit_codes":[%s],"redacted_stderr_path":"%s","stderr_sha256":"%s"}\n' \
    "$state" "$started_at" "$completed_at" "$stage_id" "$command_id" "$command_label" "$script_name" "$line_number" "$exit_code" "$exit_code" "$(basename "$stderr_redacted")" "$stderr_sha" > "$tmp"
  mv -f "$tmp" "$record"
}

on_exit() {
  local exit_code=$?
  if [[ $completed == false ]]; then
    printf '%s\n' 'unexpected wrapper exit' >> "$stderr_raw"
    persist "$exit_code" FAILED "$started_at" "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  fi
  rm -f -- "$stderr_raw" "$stdout_raw"
}
trap on_exit EXIT HUP INT TERM

started_at=$(date -u +%Y-%m-%dT%H:%M:%SZ)
[[ -f $sql_file && ! -L $sql_file ]] || { printf '%s\n' 'sealed SQL file missing or unsafe' > "$stderr_raw"; completed=true; persist 66 FAILED "$started_at" "$(date -u +%Y-%m-%dT%H:%M:%SZ)"; exit 66; }

line_number=$((LINENO + 2))
set +e
docker exec -i "$database_container" sh -eu -c 'exec psql -X -qAt -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < "$sql_file" > "$stdout_raw" 2> "$stderr_raw"
child_exit=$?
set -e
if [[ $child_exit -ne 0 ]]; then
  completed=true
  persist "$child_exit" FAILED "$started_at" "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  exit "$child_exit"
fi

value=$(tr -d '\r\n' < "$stdout_raw")
if [[ ! $value =~ ^[0-9]+$ ]]; then
  printf '%s\n' 'capacity output is empty or non-numeric' >> "$stderr_raw"
  completed=true
  persist 65 FAILED "$started_at" "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  exit 65
fi

completed=true
persist 0 COMPLETED "$started_at" "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
printf 'databaseCapacity=PASS availableConnections=%s readonly=true commandId=%s\n' "$value" "$command_id"
