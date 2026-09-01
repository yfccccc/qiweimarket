#!/usr/bin/env bash
set -Eeuo pipefail

[[ $# -ge 1 && $# -le 2 ]] || { printf '%s\n' 'usage: sealed-readonly-query.sh <query-id> [database-name]' >&2; exit 2; }
query_id=$1
database_name=${2:-__MARKETCLAW_DEFAULT_DATABASE__}
script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
sql_root=$script_dir/../sql
evidence_dir=${MARKETCLAW_READONLY_EVIDENCE_DIR:?MARKETCLAW_READONLY_EVIDENCE_DIR is required}
database_container=${MARKETCLAW_SHARED_DATABASE_CONTAINER:?MARKETCLAW_SHARED_DATABASE_CONTAINER is required}

case "$query_id" in
  synthetic-identity-count) sql_name=synthetic-identity-count-readonly.sql; schema=zero; command_id=INITIAL_RO_001_SYNTHETIC_IDENTITY_COUNT ;;
  migration-count) sql_name=migration-count-readonly.sql; schema=integer; command_id=READONLY_DB_002_MIGRATION_COUNT ;;
  migration-names) sql_name=migration-names-readonly.sql; schema=names; command_id=READONLY_DB_003_MIGRATION_NAMES ;;
  migration-exception-counts) sql_name=migration-exception-counts-readonly.sql; schema=triplet; command_id=READONLY_DB_004_MIGRATION_EXCEPTIONS ;;
  restored-table-count) sql_name=restored-table-count-readonly.sql; schema=positive; command_id=READONLY_DB_005_RESTORED_TABLE_COUNT ;;
  *) printf '%s\n' 'unknown sealed readonly query id' >&2; exit 64 ;;
esac

stage_id=SEALED_READONLY_DATABASE_QUERY
command_label=sealed-readonly-query-stdin
script_name=$(basename "$0")
sql_file=$sql_root/$sql_name
record=$evidence_dir/${command_id}.json
stderr_redacted=$evidence_dir/${command_id}.stderr.redacted
completed=false
started_at=$(date -u +%Y-%m-%dT%H:%M:%SZ)
line_number=0
primary_exit=0
umask 077
mkdir -p "$evidence_dir"
stderr_raw=$(mktemp "$evidence_dir/.readonly-stderr.XXXXXX")
stdout_raw=$(mktemp "$evidence_dir/.readonly-stdout.XXXXXX")

redact() {
  sed -E \
    -e 's#(postgres(ql)?|mysql)://[^[:space:]]+#\1://[REDACTED]#Ig' \
    -e 's#((password|token|cookie|authorization|session)[=:][[:space:]]*)[^[:space:]]+#\1[REDACTED]#Ig' \
    -e 's#(Basic[[:space:]]+)[A-Za-z0-9+/=]+#\1[REDACTED]#Ig' \
    "$stderr_raw" > "$stderr_redacted"
}

persist() {
  local exit_code=$1 state=$2 completed_at=$3 stderr_sha temporary
  redact
  stderr_sha=$(sha256sum "$stderr_redacted" | cut -d' ' -f1)
  temporary=$record.tmp.$$
  printf '{"state":"%s","started_at":"%s","completed_at":"%s","stage_id":"%s","command_id":"%s","command_label":"%s","query_id":"%s","script_name":"%s","line_number":%s,"exit_code":%s,"pipeline_exit_codes":[%s],"redacted_stderr_path":"%s","stderr_sha256":"%s"}\n' \
    "$state" "$started_at" "$completed_at" "$stage_id" "$command_id" "$command_label" "$query_id" "$script_name" "$line_number" "$exit_code" "$exit_code" "$(basename "$stderr_redacted")" "$stderr_sha" > "$temporary"
  mv -f -- "$temporary" "$record"
}

finish_failure() {
  local code=$1 message=$2
  [[ $primary_exit -ne 0 ]] || primary_exit=$code
  printf '%s\n' "$message" >> "$stderr_raw"
  completed=true
  persist "$primary_exit" FAILED "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  exit "$primary_exit"
}

on_exit() {
  local observed=$? cleanup_exit=0
  trap - EXIT HUP INT TERM
  if [[ $completed == false ]]; then
    [[ $primary_exit -ne 0 ]] || primary_exit=$observed
    [[ $primary_exit -ne 0 ]] || primary_exit=1
    printf '%s\n' 'unexpected sealed query wrapper exit' >> "$stderr_raw"
    persist "$primary_exit" FAILED "$(date -u +%Y-%m-%dT%H:%M:%SZ)" || true
  fi
  rm -f -- "$stderr_raw" "$stdout_raw" || cleanup_exit=$?
  if [[ $completed == true && $observed -eq 0 && $cleanup_exit -ne 0 ]]; then exit "$cleanup_exit"; fi
  exit "$observed"
}
trap on_exit EXIT HUP INT TERM

[[ -f $sql_file && ! -L $sql_file ]] || finish_failure 66 'sealed SQL asset is missing or unsafe'
[[ $database_name == __MARKETCLAW_DEFAULT_DATABASE__ || $database_name =~ ^[A-Za-z0-9_]+$ ]] || finish_failure 64 'database name is not an exact identifier'

line_number=$((LINENO + 2))
set +e
docker exec -i "$database_container" sh -eu -c '
  database=$1
  [ "$database" != __MARKETCLAW_DEFAULT_DATABASE__ ] || database=$POSTGRES_DB
  exec psql -X -qAt -F "|" -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$database"
' sh "$database_name" < "$sql_file" > "$stdout_raw" 2> "$stderr_raw"
primary_exit=$?
set -e
[[ $primary_exit -eq 0 ]] || finish_failure "$primary_exit" 'sealed readonly query child failed'

mapfile -t rows < "$stdout_raw"
for index in "${!rows[@]}"; do rows[$index]=${rows[$index]%$'\r'}; done
case "$schema" in
  zero) [[ ${#rows[@]} -eq 1 && ${rows[0]} == 0 ]] || finish_failure 65 'synthetic identity output must be exactly one zero row' ;;
  integer) [[ ${#rows[@]} -eq 1 && ${rows[0]} =~ ^[0-9]+$ ]] || finish_failure 65 'integer query output schema mismatch' ;;
  positive) [[ ${#rows[@]} -eq 1 && ${rows[0]} =~ ^[0-9]+$ && ${rows[0]} -gt 0 ]] || finish_failure 65 'positive integer query output schema mismatch' ;;
  triplet) [[ ${#rows[@]} -eq 1 && ${rows[0]} =~ ^[0-9]+\|[0-9]+\|[0-9]+$ ]] || finish_failure 65 'triplet query output schema mismatch' ;;
  names)
    [[ ${#rows[@]} -gt 0 ]] || finish_failure 65 'migration names output is empty'
    previous=
    for row in "${rows[@]}"; do
      [[ $row =~ ^[A-Za-z0-9_.-]+$ ]] || finish_failure 65 'migration name output schema mismatch'
      [[ -z $previous || $previous < $row ]] || finish_failure 65 'migration names are not unique and sorted'
      previous=$row
    done
    ;;
esac

completed=true
persist 0 COMPLETED "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
printf '%s\n' "${rows[@]}"
