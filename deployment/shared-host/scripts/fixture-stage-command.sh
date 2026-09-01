#!/usr/bin/env bash
set -Eeuo pipefail

[[ $# -eq 2 ]] || { printf '%s\n' 'fixtureStageCommand=FAIL reason=usage' >&2; exit 2; }
stage_id=$1
command_id=$2
[[ $stage_id == SYNTHETIC_FIXTURE_STAGING || $stage_id == SYNTHETIC_FIXTURE_CLEANUP ]] || { printf '%s\n' 'fixtureStageCommand=FAIL reason=stage-id' >&2; exit 2; }

evidence=${MARKETCLAW_CHANGE_EVIDENCE_DIR:?MARKETCLAW_CHANGE_EVIDENCE_DIR is required}
runtime=${MARKETCLAW_FIXTURE_RUNTIME_DIR:?MARKETCLAW_FIXTURE_RUNTIME_DIR is required}
candidate=${MARKETCLAW_FIXTURE_CANDIDATE_CONTAINER:?MARKETCLAW_FIXTURE_CANDIDATE_CONTAINER is required}
fixture_mode=${MARKETCLAW_FIXTURE_MODE:?MARKETCLAW_FIXTURE_MODE is required}
profile_root=${MARKETCLAW_FIXTURE_PROFILE_ROOT:?MARKETCLAW_FIXTURE_PROFILE_ROOT is required}
fixture_authority=${MARKETCLAW_FIXTURE_AUTHORITY:?MARKETCLAW_FIXTURE_AUTHORITY is required}
fixture_schema=${MARKETCLAW_FIXTURE_SCHEMA:?MARKETCLAW_FIXTURE_SCHEMA is required}
fixture_template=${MARKETCLAW_FIXTURE_TEMPLATE:?MARKETCLAW_FIXTURE_TEMPLATE is required}
fixture_renderer=${MARKETCLAW_FIXTURE_RENDERER:?MARKETCLAW_FIXTURE_RENDERER is required}
fixture_verifier=${MARKETCLAW_FIXTURE_VERIFIER:?MARKETCLAW_FIXTURE_VERIFIER is required}
fixture_source=${MARKETCLAW_FIXTURE_SOURCE:?MARKETCLAW_FIXTURE_SOURCE is required}
fixture_target=${MARKETCLAW_FIXTURE_TARGET:-/tmp/rc13-production-gate-fixture-runner.js}
fixture_instance=$runtime/fixture-instance.json
fixture_instance_metadata=$runtime/fixture-instance-authority.properties
fixture_instance_target=${MARKETCLAW_FIXTURE_INSTANCE_TARGET:-/tmp/rc13-production-gate-fixture-instance.json}
htpasswd=${MARKETCLAW_FIXTURE_HTPASSWD:?MARKETCLAW_FIXTURE_HTPASSWD is required}
change_window_id=${MARKETCLAW_CHANGE_WINDOW_ID:?MARKETCLAW_CHANGE_WINDOW_ID is required}
suffix=${MARKETCLAW_FIXTURE_SUFFIX:-}
if [[ -f $fixture_instance_metadata ]]; then suffix=$(sed -n 's/^fixture_suffix=//p' "$fixture_instance_metadata"); fi
health_url=${MARKETCLAW_FIXTURE_HEALTH_URL:-http://127.0.0.1:3213/api/health}
basic_user=${MARKETCLAW_FIXTURE_BASIC_USER:-}
admin_email=${MARKETCLAW_FIXTURE_ADMIN_EMAIL:-}
sales_email=${MARKETCLAW_FIXTURE_SALES_EMAIL:-}
basic_password=${MARKETCLAW_FIXTURE_BASIC_PASSWORD:-}
admin_password=${MARKETCLAW_FIXTURE_ADMIN_PASSWORD:-}
sales_password=${MARKETCLAW_FIXTURE_SALES_PASSWORD:-}
other_password=${MARKETCLAW_FIXTURE_OTHER_PASSWORD:-}

umask 077

case "$command_id" in
  FIXTURE_001_VALIDATE_CONTRACT)
    [[ $fixture_mode == PRODUCTION || $fixture_mode == LOCAL_TEST ]]
    [[ $fixture_mode != PRODUCTION || ${MARKETCLAW_FIXTURE_EXTERNAL_OVERRIDE_DETECTED:-false} == false ]]
    [[ $basic_user =~ ^[A-Za-z0-9._-]{1,80}$ ]]
    [[ $admin_email =~ ^[^[:space:]@]+@example\.invalid$ ]]
    [[ $sales_email =~ ^[^[:space:]@]+@example\.invalid$ ]]
    [[ ${#basic_password} -ge 24 && ${#admin_password} -ge 24 && ${#sales_password} -ge 24 && ${#other_password} -ge 24 ]]
    [[ $fixture_target == /tmp/* && $fixture_target != *$'\n'* ]]
    [[ $fixture_instance_target == /tmp/* && $fixture_instance_target != *$'\n'* ]]
    ;;
  FIXTURE_002_VALIDATE_EMBEDDED_ASSETS)
    node "$fixture_verifier" --profile-root "$profile_root" --authority "$fixture_authority" >/dev/null
    [[ -f $fixture_source && -f $fixture_schema && -f $fixture_template && -f $fixture_renderer ]]
    node --check "$fixture_source" >/dev/null
    node --check "$fixture_renderer" >/dev/null
    ;;
  FIXTURE_003_CREATE_RUNTIME)
    [[ ! -e $runtime ]]
    install -d -m 700 "$runtime"
    ;;
  FIXTURE_004_RENDER_WINDOW_INSTANCE)
    node "$fixture_renderer" --template "$fixture_template" --schema "$fixture_schema" --change-window-id "$change_window_id" --output "$fixture_instance" --metadata "$fixture_instance_metadata" >/dev/null
    ;;
  FIXTURE_005_SEAL_WINDOW_INSTANCE)
    [[ -s $fixture_instance && -s $fixture_instance_metadata ]]
    instance_sha=$(sed -n 's/^fixture_instance_sha256=//p' "$fixture_instance_metadata")
    [[ $instance_sha =~ ^[a-f0-9]{64}$ ]]
    [[ $(sha256sum "$fixture_instance" | awk '{print $1}') == "$instance_sha" ]]
    [[ $(sed -n 's/^change_window_id=//p' "$fixture_instance_metadata") == "$change_window_id" ]]
    suffix=$(sed -n 's/^fixture_suffix=//p' "$fixture_instance_metadata")
    [[ $admin_email == rc13-$suffix-admin-a@example.invalid ]]
    [[ $sales_email == rc13-$suffix-sales-a@example.invalid ]]
    cp -p "$fixture_instance_metadata" "$evidence/FIXTURE_INSTANCE_AUTHORITY.properties.tmp.$$"
    mv -f "$evidence/FIXTURE_INSTANCE_AUTHORITY.properties.tmp.$$" "$evidence/FIXTURE_INSTANCE_AUTHORITY.properties"
    ;;
  FIXTURE_006_BACKUP_AUTH_FILE)
    [[ -f $htpasswd ]]
    cp -p "$htpasswd" "$runtime/htpasswd.original"
    sha256sum "$runtime/htpasswd.original" | awk '{print $1}' > "$runtime/htpasswd.original.sha256"
    ;;
  FIXTURE_007_PREPARE_AUTH_FILE)
    [[ $(awk -F: -v user="$basic_user" '$1==user{count++} END{print count+0}' "$htpasswd") == 0 ]]
    cp -p "$htpasswd" "$runtime/htpasswd.new"
    basic_hash=$(openssl passwd -apr1 "$basic_password")
    printf '%s:%s\n' "$basic_user" "$basic_hash" >> "$runtime/htpasswd.new"
    chown --reference="$htpasswd" "$runtime/htpasswd.new"
    chmod --reference="$htpasswd" "$runtime/htpasswd.new"
    ;;
  FIXTURE_008_INSTALL_AUTH_ATOMICALLY)
    : > "$runtime/auth-installed.marker"
    mv -f "$runtime/htpasswd.new" "$htpasswd"
    ;;
  FIXTURE_009_VERIFY_AUTH_ACCESS)
    [[ $(stat -c '%U:%G:%a' "$htpasswd") == 'root:www:640' ]]
    su -s /bin/sh -c "test -r '$htpasswd'" www
    ;;
  FIXTURE_010_NETWORK_HEALTH_PROBE)
    [[ $(curl -sS -o /dev/null -w '%{http_code}' --max-time 15 "$health_url") == 200 ]]
    ;;
  FIXTURE_011_COPY_FIXTURE_ASSETS)
    docker cp "$fixture_source" "$candidate:$fixture_target"
    docker cp "$fixture_instance" "$candidate:$fixture_instance_target"
    ;;
  FIXTURE_012_SET_FIXTURE_PERMISSION)
    docker exec -u 0 "$candidate" chmod 644 "$fixture_target" "$fixture_instance_target"
    ;;
  FIXTURE_013_SETUP_FIXTURE)
    : > "$runtime/fixture-setup-attempted.marker"
    docker exec \
      -e NODE_PATH=/app/node_modules \
      -e RC13_ACCEPTANCE_ADMIN_PASSWORD="$admin_password" \
      -e RC13_ACCEPTANCE_SALES_PASSWORD="$sales_password" \
      -e RC13_ACCEPTANCE_OTHER_PASSWORD="$other_password" \
      "$candidate" node "$fixture_target" setup "$fixture_instance_target" > "$runtime/fixture-setup.json"
    ;;
  FIXTURE_014_VALIDATE_SETUP_JSON)
    node -e 'const fs=require("node:fs");const value=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));if (!value || value.fixture!=="READY" || value.secretValuesPrinted!==false) process.exit(1)' "$runtime/fixture-setup.json"
    ;;
  FIXTURE_015_VERIFY_FIXTURE_COUNTS)
    fixture_counts=$(docker exec -e NODE_PATH=/app/node_modules "$candidate" node "$fixture_target" counts "$fixture_instance_target")
    node -e 'const value=JSON.parse(process.argv[1]);if(value.recordsA!==0||value.foreignVisibleFromA!==0)process.exit(1)' "$fixture_counts"
    ;;
  FIXTURE_016_PERSIST_STAGE_RESULT)
    original_sha=$(tr -d '\r\n' < "$runtime/htpasswd.original.sha256")
    result_tmp="$evidence/FIXTURE_STAGE.properties.tmp.$$"
    printf '%s\n' \
      'fixture_stage=PASS' \
      "fixture_suffix=$suffix" \
      "formal_htpasswd_original_sha256=$original_sha" \
      'temporary_basic_auth_installed=true' \
      'temporary_basic_auth_worker_readable=true' \
      'fixture_setup_json_valid=true' \
      'battle_record_before=0' \
      'foreign_visible_from_a=0' \
      'plaintext_credentials_persisted=false' \
      'secret_values_printed=false' > "$result_tmp"
    mv -f "$result_tmp" "$evidence/FIXTURE_STAGE.properties"
    ;;
  CLEANUP_901_REMOVE_FIXTURE_DATA)
    if [[ -f $runtime/fixture-setup-attempted.marker ]]; then
      docker exec -e NODE_PATH=/app/node_modules "$candidate" node "$fixture_target" cleanup "$fixture_instance_target" >/dev/null
    fi
    ;;
  CLEANUP_902_REMOVE_FIXTURE_FILE)
    docker exec -u 0 "$candidate" rm -f "$fixture_target" "$fixture_instance_target"
    ;;
  CLEANUP_903_RESTORE_AUTH_FILE)
    if [[ -f $runtime/auth-installed.marker && -f $runtime/htpasswd.original ]]; then
      cp -p "$runtime/htpasswd.original" "$runtime/htpasswd.restore"
      mv -f "$runtime/htpasswd.restore" "$htpasswd"
    fi
    ;;
  CLEANUP_904_REMOVE_RUNTIME)
    rm -rf -- "$runtime"
    [[ ! -e $runtime ]]
    ;;
  *)
    printf 'fixtureStageCommand=FAIL reason=unknown-command commandId=%s\n' "$command_id" >&2
    exit 2
    ;;
esac

printf 'fixtureStageCommand=PASS stageId=%s commandId=%s\n' "$stage_id" "$command_id"
