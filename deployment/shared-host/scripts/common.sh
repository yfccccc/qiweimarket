#!/usr/bin/env sh
set -eu

profile_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
compose_file=${MARKETCLAW_COMPOSE_FILE:-$profile_dir/compose.yml}
project_name=${MARKETCLAW_COMPOSE_PROJECT_NAME:-marketclaw-rc8-shared-host}
dry_run=${MARKETCLAW_DRY_RUN:-false}
source_name=${MARKETCLAW_SOURCE:-rc5-current}

compose() {
  docker compose --project-name "$project_name" --env-file "${MARKETCLAW_ENV_FILE:-$profile_dir/.env}" --file "$compose_file" "$@"
}

require_value() {
  variable=$1
  eval "value=\${$variable-}"
  if [ -z "$value" ]; then
    printf '%s is required\n' "$variable" >&2
    exit 1
  fi
}

require_immutable_image() {
  variable=$1
  require_value "$variable"
  eval "value=\${$variable}"
  if ! printf '%s' "$value" | grep -Eq '@sha256:[0-9a-f]{64}$'; then
    printf '%s must be pinned by sha256 digest\n' "$variable" >&2
    exit 1
  fi
}

require_absolute_path() {
  variable=$1
  require_value "$variable"
  eval "value=\${$variable}"
  case "$value" in /*) ;; *) printf '%s must be an absolute path\n' "$variable" >&2; exit 1 ;; esac
}

require_marketclaw_path() {
  variable=$1
  require_absolute_path "$variable"
  eval "value=\${$variable}"
  case "$value" in *market.zhengmu.cn*|*marketclaw*) ;; *) printf '%s must identify only MarketClaw\n' "$variable" >&2; exit 1 ;; esac
}

require_exact_identifier() {
  variable=$1
  require_value "$variable"
  eval "value=\${$variable}"
  if ! printf '%s' "$value" | grep -Eq '^[A-Za-z0-9][A-Za-z0-9_.-]*$'; then
    printf '%s is not an exact Docker identifier\n' "$variable" >&2
    exit 1
  fi
}

parse_source_args() {
  source_name=${MARKETCLAW_SOURCE:-rc5-current}
  while [ "$#" -gt 0 ]; do
    case "$1" in
      --source) [ "$#" -ge 2 ] || { printf '%s\n' '--source requires a value' >&2; exit 1; }; source_name=$2; shift 2 ;;
      --source=*) source_name=${1#--source=}; shift ;;
      *) printf 'unsupported argument: %s\n' "$1" >&2; exit 1 ;;
    esac
  done
  case "$source_name" in rc5-current|rc8-current) ;; *) printf 'unsupported source: %s\n' "$source_name" >&2; exit 1 ;; esac
}

select_source() {
  case "$source_name" in
    rc5-current)
      for variable in MARKETCLAW_RC5_PROJECT_NAME MARKETCLAW_RC5_APP_CONTAINER MARKETCLAW_RC5_DATABASE_CONTAINER MARKETCLAW_RC5_COMPOSE_FILE MARKETCLAW_RC5_ENV_FILE MARKETCLAW_RC5_STORAGE_PATH; do require_value "$variable"; done
      require_exact_identifier MARKETCLAW_RC5_PROJECT_NAME
      require_exact_identifier MARKETCLAW_RC5_APP_CONTAINER
      require_exact_identifier MARKETCLAW_RC5_DATABASE_CONTAINER
      require_absolute_path MARKETCLAW_RC5_COMPOSE_FILE
      require_absolute_path MARKETCLAW_RC5_ENV_FILE
      require_absolute_path MARKETCLAW_RC5_STORAGE_PATH
      source_project=$MARKETCLAW_RC5_PROJECT_NAME
      source_app_container=$MARKETCLAW_RC5_APP_CONTAINER
      source_database_container=$MARKETCLAW_RC5_DATABASE_CONTAINER
      source_compose_file=$MARKETCLAW_RC5_COMPOSE_FILE
      source_env_file=$MARKETCLAW_RC5_ENV_FILE
      source_storage_path=$MARKETCLAW_RC5_STORAGE_PATH
      ;;
    rc8-current)
      require_exact_identifier MARKETCLAW_SHARED_DATABASE_CONTAINER
      source_project=$project_name
      if [ "$dry_run" = true ]; then
        source_app_container=${MARKETCLAW_RC8_APP_CONTAINER:-marketclaw-rc8-shared-host-app-1}
      else
        source_app_container=$(compose ps -q app)
      fi
      [ -n "$source_app_container" ] || { printf '%s\n' 'RC8 app container is not running' >&2; exit 1; }
      source_database_container=$MARKETCLAW_SHARED_DATABASE_CONTAINER
      source_compose_file=$compose_file
      source_env_file=${MARKETCLAW_ENV_FILE:-$profile_dir/.env}
      source_storage_path=${MARKETCLAW_RC8_STORAGE_PATH:-marketclaw-storage-volume}
      ;;
  esac
}

database_exec() {
  docker exec "$source_database_container" sh -eu -c 'exec "$@"' sh "$@"
}

database_dump() {
  docker exec "$source_database_container" sh -eu -c 'exec pg_dump --format=custom --no-owner --no-acl -U "$POSTGRES_USER" "$POSTGRES_DB"'
}

database_restore_list() {
  docker exec -i "$source_database_container" pg_restore --list
}

migration_count() {
  docker exec "$source_database_container" sh -eu -c 'psql -At -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT count(*) FROM \"_prisma_migrations\" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL"'
}

print_plan() {
  printf 'dryRun=true source=%s profile=SHARED_HOST_NGINX_COMPAT steps=%s\n' "$source_name" "$1"
}

capacity_gate() {
  available_kb=$(df -Pk / | awk 'NR==2 {print $4}')
  used_percent=$(df -Pk / | awk 'NR==2 {gsub(/%/,"",$5); print $5}')
  [ "$available_kb" -ge 36700160 ] && [ "$used_percent" -le 70 ] || {
    printf 'capacityGate=FAIL freeKB=%s diskUsagePercent=%s\n' "$available_kb" "$used_percent" >&2
    exit 1
  }
}

require_loopback_port_free() {
  if ss -ltn | awk '{print $4}' | grep -Eq '(^|:)3210$'; then
    printf '%s\n' 'portGate=FAIL port=3210 already-listening' >&2
    exit 1
  fi
}

require_shared_database_topology() {
  require_exact_identifier MARKETCLAW_SHARED_DATABASE_NETWORK
  require_exact_identifier MARKETCLAW_SHARED_DATABASE_CONTAINER
  require_exact_identifier MARKETCLAW_SHARED_DATABASE_HOST
  docker network inspect "$MARKETCLAW_SHARED_DATABASE_NETWORK" >/dev/null
  docker network inspect "$MARKETCLAW_SHARED_DATABASE_NETWORK" --format '{{range $key,$value := .Containers}}{{$value.Name}}{{println}}{{end}}' | grep -Fxq "$MARKETCLAW_SHARED_DATABASE_CONTAINER"
  running=$(docker inspect --format '{{.State.Running}}' "$MARKETCLAW_SHARED_DATABASE_CONTAINER")
  [ "$running" = true ] || { printf '%s\n' 'sharedDatabaseGate=FAIL database-not-running' >&2; exit 1; }
}

verify_repo_digest() {
  image_ref=$1
  expected=${image_ref##*@}
  docker image inspect "$image_ref" --format '{{json .RepoDigests}}' | grep -Fq "$expected"
}

pull_with_retry() {
  image_ref=$1
  attempts=${MARKETCLAW_PULL_RETRIES:-3}
  timeout_seconds=${MARKETCLAW_PULL_TIMEOUT_SECONDS:-300}
  attempt=1
  while ! timeout "$timeout_seconds" docker pull "$image_ref"; do
    [ "$attempt" -lt "$attempts" ] || return 1
    attempt=$((attempt + 1))
  done
  verify_repo_digest "$image_ref"
}
