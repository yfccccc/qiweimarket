#!/usr/bin/env bash
set -uo pipefail

output_dir=${MARKETCLAW_ORCHESTRATOR_OUTPUT_DIR:?MARKETCLAW_ORCHESTRATOR_OUTPUT_DIR is required}
task=${MARKETCLAW_ORCHESTRATOR_TASK:?MARKETCLAW_ORCHESTRATOR_TASK is required}
task_name=${MARKETCLAW_ORCHESTRATOR_TASK_NAME:-candidate-transport-preflight}
child_result=${MARKETCLAW_ORCHESTRATOR_CHILD_RESULT:-$output_dir/TRANSPORT_PREFLIGHT_RESULT.properties}
expected_pass_line=${MARKETCLAW_ORCHESTRATOR_EXPECTED_PASS_LINE:-transport_preflight=PASS}
injected_exit=${MARKETCLAW_ORCHESTRATOR_INJECT_EXIT_CODE:-}
result=$output_dir/ORCHESTRATOR_RESULT.properties
started=$(date -Iseconds)
umask 077
mkdir -p "$output_dir"

child_exit=0
failure_reason=NONE
if [[ -n $injected_exit ]]; then
  case "$injected_exit" in 1|7|126) child_exit=$injected_exit; failure_reason=FAULT_INJECTION ;; *) child_exit=2; failure_reason=INVALID_FAULT_INJECTION ;; esac
elif [[ ! -r $task ]]; then
  child_exit=126
  failure_reason=TASK_NOT_READABLE
else
  bash "$task" > "$output_dir/ORCHESTRATOR_CHILD.stdout" 2> "$output_dir/ORCHESTRATOR_CHILD.stderr"
  child_exit=$?
  if [[ $child_exit -ne 0 ]]; then
    failure_reason=CHILD_NONZERO_EXIT
  elif [[ ! -r $child_result ]]; then
    child_exit=1
    failure_reason=CHILD_RESULT_MISSING
  else
    grep -Fxq "$expected_pass_line" "$child_result"
    pass_line_exit=$?
    grep -Eq '(^|_)(result|preflight|gate)=FAIL$|^final_state=BLOCKED_SAFE$' "$child_result"
    internal_fail_exit=$?
    if [[ $pass_line_exit -ne 0 || $internal_fail_exit -eq 0 ]]; then
      child_exit=1
      failure_reason=CHILD_RESULT_NOT_PASS
    fi
  fi
fi

completed=$(date -Iseconds)
if [[ $child_exit -eq 0 ]]; then
  cat > "$result" <<EOF
orchestrator_result=PASS
task_name=$task_name
failed_subtask=NONE
child_exit_code=0
started_timestamp=$started
completed_timestamp=$completed
child_result_verified=true
internal_fail_present=false
EOF
  printf 'orchestrator=PASS task=%s childExit=0\n' "$task_name"
  exit 0
fi

cat > "$result" <<EOF
orchestrator_result=FAIL
task_name=$task_name
failed_subtask=$task_name
child_exit_code=$child_exit
failure_reason=$failure_reason
started_timestamp=$started
failed_timestamp=$completed
child_result_verified=false
EOF
printf 'orchestrator=FAIL task=%s childExit=%s reason=%s\n' "$task_name" "$child_exit" "$failure_reason" >&2
exit "$child_exit"
