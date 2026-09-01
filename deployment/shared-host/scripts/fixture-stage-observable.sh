#!/usr/bin/env bash
set -Eeuo pipefail

[[ $# -eq 1 && ( $1 == stage || $1 == cleanup ) ]] || { printf '%s\n' 'usage: fixture-stage-observable.sh <stage|cleanup>' >&2; exit 2; }
mode=$1
script_name=${0##*/}
script_dir=$(CDPATH= cd -- "${0%/*}" && pwd)
profile_dir=$(CDPATH= cd -- "$script_dir/.." && pwd)
fixture_mode=${MARKETCLAW_FIXTURE_MODE:-PRODUCTION}
external_override_detected=false
if [[ $fixture_mode == PRODUCTION ]]; then
  [[ -z ${MARKETCLAW_FIXTURE_SOURCE:-} ]] || external_override_detected=true
  [[ -z ${MARKETCLAW_FIXTURE_COMMAND_DRIVER:-} ]] || external_override_detected=true
  driver=$script_dir/fixture-stage-command.sh
  MARKETCLAW_FIXTURE_SOURCE=$profile_dir/fixtures/rc13-production-gate-fixture-runner.js
elif [[ $fixture_mode == LOCAL_TEST ]]; then
  driver=${MARKETCLAW_FIXTURE_COMMAND_DRIVER:-$script_dir/fixture-stage-command.sh}
  MARKETCLAW_FIXTURE_SOURCE=${MARKETCLAW_FIXTURE_SOURCE:-$profile_dir/fixtures/rc13-production-gate-fixture-runner.js}
else
  printf '%s\n' 'fixtureStageWrapper=FAIL reason=invalid-fixture-mode' >&2
  exit 2
fi
evidence=${MARKETCLAW_CHANGE_EVIDENCE_DIR:?MARKETCLAW_CHANGE_EVIDENCE_DIR is required}
run_id=${MARKETCLAW_CHANGE_RUN_ID:?MARKETCLAW_CHANGE_RUN_ID is required}
[[ $run_id =~ ^[A-Za-z0-9][A-Za-z0-9._+-]{7,80}$ ]] || { printf '%s\n' 'fixtureStageWrapper=FAIL reason=invalid-run-id' >&2; exit 2; }
change_window_id=${MARKETCLAW_CHANGE_WINDOW_ID:-$run_id}
[[ $change_window_id =~ ^[A-Za-z0-9][A-Za-z0-9._+-]{7,80}$ ]] || { printf '%s\n' 'fixtureStageWrapper=FAIL reason=invalid-change-window-id' >&2; exit 2; }
MARKETCLAW_FIXTURE_PROFILE_ROOT=$profile_dir
MARKETCLAW_FIXTURE_AUTHORITY=$profile_dir/fixtures/FIXTURE_ASSET_AUTHORITY.properties
MARKETCLAW_FIXTURE_SCHEMA=$profile_dir/fixtures/rc13-production-gate-fixture.schema.json
MARKETCLAW_FIXTURE_TEMPLATE=$profile_dir/fixtures/rc13-production-gate-fixture.template.json
MARKETCLAW_FIXTURE_RENDERER=$profile_dir/tools/render-production-gate-fixture.js
MARKETCLAW_FIXTURE_VERIFIER=$profile_dir/tools/verify-fixture-assets.js
MARKETCLAW_FIXTURE_EXTERNAL_OVERRIDE_DETECTED=$external_override_detected
export MARKETCLAW_FIXTURE_MODE MARKETCLAW_FIXTURE_PROFILE_ROOT MARKETCLAW_FIXTURE_AUTHORITY MARKETCLAW_FIXTURE_SCHEMA MARKETCLAW_FIXTURE_TEMPLATE MARKETCLAW_FIXTURE_RENDERER MARKETCLAW_FIXTURE_VERIFIER MARKETCLAW_FIXTURE_SOURCE MARKETCLAW_FIXTURE_EXTERNAL_OVERRIDE_DETECTED MARKETCLAW_CHANGE_WINDOW_ID

stage_id=SYNTHETIC_FIXTURE_STAGING
if [[ $mode == cleanup ]]; then stage_id=SYNTHETIC_FIXTURE_CLEANUP; fi
commands_dir=$evidence/commands
stderr_dir=$evidence/stderr
summary=$evidence/FIXTURE_WRAPPER_RESULT.properties
umask 077
mkdir -p "$commands_dir" "$stderr_dir"

current_command_id=WRAPPER_BOOTSTRAP
current_label=wrapper-bootstrap
current_line=$LINENO
current_started=$(date -Iseconds)
current_stderr_path=NONE
failure_recorded=false
cleanup_failed=false
cleanup_attempted=false
primary_exit=0

atomic_write() {
  local target=$1
  local temporary=$target.tmp.$$
  cat > "$temporary"
  mv -f "$temporary" "$target"
}

json_pipeline_codes() {
  local output='[' separator='' code
  for code in "$@"; do output+="$separator$code"; separator=','; done
  printf '%s]' "$output"
}

redact_stream() {
  awk '
    function replace_exact(line, secret, before, after) {
      if (secret == "") return line
      while ((before = index(line, secret)) > 0) {
        after = before + length(secret)
        line = substr(line, 1, before - 1) "[REDACTED]" substr(line, after)
      }
      return line
    }
    {
      line=$0
      line=replace_exact(line, ENVIRON["MARKETCLAW_FIXTURE_BASIC_PASSWORD"])
      line=replace_exact(line, ENVIRON["MARKETCLAW_FIXTURE_ADMIN_PASSWORD"])
      line=replace_exact(line, ENVIRON["MARKETCLAW_FIXTURE_SALES_PASSWORD"])
      line=replace_exact(line, ENVIRON["MARKETCLAW_FIXTURE_OTHER_PASSWORD"])
      lower=tolower(line)
      if (lower ~ /(authorization|cookie|password|passwd|token|api[_-]?key|client[_-]?secret|postgres:\/\/|postgresql:\/\/)/) {
        print "[REDACTED_SENSITIVE_DIAGNOSTIC]"
      } else {
        print line
      }
    }
  '
}

persist_record() {
  local command_id=$1 label=$2 line_number=$3 started_at=$4 completed_at=$5 exit_code=$6 pipeline_codes=$7 stderr_path=$8 stderr_sha=$9 result=${10} cleanup=${11}
  local target=$commands_dir/$command_id.json completed_json exit_json sha_json
  completed_json=null; [[ $completed_at != NONE ]] && completed_json="\"$completed_at\""
  exit_json=null; [[ $exit_code != NONE ]] && exit_json=$exit_code
  sha_json=null; [[ $stderr_sha != NONE ]] && sha_json="\"$stderr_sha\""
  {
    printf '{\n'
    printf '  "run_id": "%s",\n' "$run_id"
    printf '  "started_at": "%s",\n' "$started_at"
    printf '  "completed_at": %s,\n' "$completed_json"
    printf '  "stage_id": "%s",\n' "$stage_id"
    printf '  "command_id": "%s",\n' "$command_id"
    printf '  "command_label": "%s",\n' "$label"
    printf '  "script_name": "%s",\n' "$script_name"
    printf '  "line_number": %s,\n' "$line_number"
    printf '  "exit_code": %s,\n' "$exit_json"
    printf '  "pipeline_exit_codes": %s,\n' "$pipeline_codes"
    printf '  "redacted_stderr_path": "%s",\n' "$stderr_path"
    printf '  "stderr_sha256": %s,\n' "$sha_json"
    printf '  "result": "%s",\n' "$result"
    printf '  "cleanup": %s\n' "$cleanup"
    printf '}\n'
  } | atomic_write "$target"
}

persist_started() {
  persist_record "$current_command_id" "$current_label" "$current_line" "$current_started" NONE NONE '[]' NONE NONE STARTED false
}

persist_unhandled() {
  local status=$1 line_number=$2 source=$3
  [[ $failure_recorded == true ]] && return 0
  failure_recorded=true
  current_command_id=WRAPPER_UNHANDLED
  current_label=$source
  current_line=$line_number
  current_started=${current_started:-$(date -Iseconds)}
  local completed; completed=$(date -Iseconds)
  persist_record "$current_command_id" "$current_label" "$current_line" "$current_started" "$completed" "$status" "[$status]" NONE NONE FAIL false
}

on_err() {
  local status=$1 line_number=$2
  trap - ERR
  persist_unhandled "$status" "$line_number" err-trap
  return "$status"
}

on_exit() {
  local status=$1 line_number=$2
  trap - ERR EXIT HUP INT TERM
  if [[ $status -ne 0 ]]; then
    persist_unhandled "$status" "$line_number" exit-trap || true
    if [[ $mode == stage && $cleanup_attempted == false ]]; then
      local failed_before_cleanup=$current_command_id
      run_cleanup_sequence || true
      current_command_id=$failed_before_cleanup
      write_summary FAIL "$status" || true
    fi
  fi
}

on_signal() {
  local status=$1
  exit "$status"
}

trap 'on_err "$?" "$LINENO"' ERR
trap 'on_exit "$?" "$LINENO"' EXIT
trap 'on_signal 129' HUP
trap 'on_signal 130' INT
trap 'on_signal 143' TERM

run_command() {
  local command_id=$1 label=$2 cleanup=$3 line_number=$4
  local stderr_relative=stderr/$command_id.stderr
  local stderr_target=$evidence/$stderr_relative
  local stderr_tmp=$stderr_target.tmp.$$
  local completed stderr_sha pipeline_json action_exit redactor_exit final_exit
  current_command_id=$command_id
  current_label=$label
  current_line=$line_number
  current_started=$(date -Iseconds)
  current_stderr_path=$stderr_relative
  persist_started

  set +e
  bash "$driver" "$stage_id" "$command_id" 2>&1 >/dev/null | redact_stream > "$stderr_tmp"
  local codes=("${PIPESTATUS[@]}")
  set -e
  action_exit=${codes[0]:-70}
  redactor_exit=${codes[1]:-70}
  final_exit=$action_exit
  if [[ $redactor_exit -ne 0 ]]; then
    final_exit=70
    rm -f -- "$stderr_tmp"
    printf '%s\n' 'stderr redaction failed; raw stream was not persisted' > "$stderr_tmp"
  fi
  mv -f "$stderr_tmp" "$stderr_target"
  stderr_sha=$(sha256sum "$stderr_target" | awk '{print $1}')
  completed=$(date -Iseconds)
  pipeline_json=$(json_pipeline_codes "${codes[@]}")
  if [[ $final_exit -eq 0 ]]; then
    persist_record "$command_id" "$label" "$line_number" "$current_started" "$completed" 0 "$pipeline_json" "$stderr_relative" "$stderr_sha" PASS "$cleanup"
    return 0
  fi
  persist_record "$command_id" "$label" "$line_number" "$current_started" "$completed" "$final_exit" "$pipeline_json" "$stderr_relative" "$stderr_sha" FAIL "$cleanup"
  failure_recorded=true
  return "$final_exit"
}

run_cleanup_sequence() {
  local status=0
  cleanup_attempted=true
  run_command CLEANUP_901_REMOVE_FIXTURE_DATA cleanup-fixture-data true "$LINENO" || { status=$?; cleanup_failed=true; }
  run_command CLEANUP_902_REMOVE_FIXTURE_FILE cleanup-fixture-file true "$LINENO" || { status=$?; cleanup_failed=true; }
  run_command CLEANUP_903_RESTORE_AUTH_FILE cleanup-restore-basic-auth true "$LINENO" || { status=$?; cleanup_failed=true; }
  run_command CLEANUP_904_REMOVE_RUNTIME cleanup-runtime true "$LINENO" || { status=$?; cleanup_failed=true; }
  return "$status"
}

write_summary() {
  local result=$1 exit_code=$2
  {
    printf 'fixture_wrapper=%s\n' "$result"
    printf 'run_id=%s\n' "$run_id"
    printf 'stage_id=%s\n' "$stage_id"
    printf 'exit_code=%s\n' "$exit_code"
    printf 'failed_command_id=%s\n' "$current_command_id"
    printf 'cleanup_result=%s\n' "$([[ $cleanup_failed == true ]] && echo FAIL || echo PASS)"
    printf 'cutover_attempted=false\n'
    printf 'cutover_count=0\n'
    printf 'automatic_cutover_permitted=false\n'
  } | atomic_write "$summary"
}

read_stage_credentials() {
  IFS= read -r MARKETCLAW_FIXTURE_BASIC_USER
  IFS= read -r MARKETCLAW_FIXTURE_BASIC_PASSWORD
  IFS= read -r MARKETCLAW_FIXTURE_ADMIN_EMAIL
  IFS= read -r MARKETCLAW_FIXTURE_ADMIN_PASSWORD
  IFS= read -r MARKETCLAW_FIXTURE_SALES_EMAIL
  IFS= read -r MARKETCLAW_FIXTURE_SALES_PASSWORD
  IFS= read -r MARKETCLAW_FIXTURE_OTHER_PASSWORD
  export MARKETCLAW_FIXTURE_BASIC_USER MARKETCLAW_FIXTURE_BASIC_PASSWORD MARKETCLAW_FIXTURE_ADMIN_EMAIL MARKETCLAW_FIXTURE_ADMIN_PASSWORD MARKETCLAW_FIXTURE_SALES_EMAIL MARKETCLAW_FIXTURE_SALES_PASSWORD MARKETCLAW_FIXTURE_OTHER_PASSWORD
}

if [[ $mode == cleanup ]]; then
  primary_exit=0
  run_cleanup_sequence || primary_exit=$?
  current_command_id=NONE
  write_summary "$([[ $primary_exit -eq 0 ]] && echo PASS || echo FAIL)" "$primary_exit"
  exit "$primary_exit"
fi

read_stage_credentials
run_primary() {
  [[ $primary_exit -eq 0 ]] || return 0
  run_command "$@" || primary_exit=$?
}

run_primary FIXTURE_001_VALIDATE_CONTRACT validate-static-contract false "$LINENO"
run_primary FIXTURE_002_VALIDATE_EMBEDDED_ASSETS validate-embedded-assets false "$LINENO"
run_primary FIXTURE_003_CREATE_RUNTIME create-private-runtime false "$LINENO"
run_primary FIXTURE_004_RENDER_WINDOW_INSTANCE render-window-bound-instance false "$LINENO"
run_primary FIXTURE_005_SEAL_WINDOW_INSTANCE seal-window-bound-instance false "$LINENO"
run_primary FIXTURE_006_BACKUP_AUTH_FILE backup-basic-auth false "$LINENO"
run_primary FIXTURE_007_PREPARE_AUTH_FILE prepare-basic-auth-copy false "$LINENO"
run_primary FIXTURE_008_INSTALL_AUTH_ATOMICALLY install-basic-auth-atomically false "$LINENO"
run_primary FIXTURE_009_VERIFY_AUTH_ACCESS verify-basic-auth-worker-access false "$LINENO"
run_primary FIXTURE_010_NETWORK_HEALTH_PROBE verify-candidate-health false "$LINENO"
run_primary FIXTURE_011_COPY_FIXTURE_ASSETS copy-fixture-assets false "$LINENO"
run_primary FIXTURE_012_SET_FIXTURE_PERMISSION set-fixture-permission false "$LINENO"
run_primary FIXTURE_013_SETUP_FIXTURE setup-fixture-subprocess false "$LINENO"
run_primary FIXTURE_014_VALIDATE_SETUP_JSON validate-setup-json false "$LINENO"
run_primary FIXTURE_015_VERIFY_FIXTURE_COUNTS verify-fixture-counts false "$LINENO"
run_primary FIXTURE_016_PERSIST_STAGE_RESULT persist-fixture-result false "$LINENO"

if [[ $primary_exit -ne 0 ]]; then
  failed_command=$current_command_id
  run_cleanup_sequence || true
  current_command_id=$failed_command
  write_summary FAIL "$primary_exit"
  exit "$primary_exit"
fi

failure_recorded=false
current_command_id=NONE
write_summary PASS 0
printf 'fixtureStageWrapper=PASS stageId=%s cutoverAttempted=false cutoverCount=0\n' "$stage_id"
