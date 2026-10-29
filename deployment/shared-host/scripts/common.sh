#!/usr/bin/env sh
set -eu

profile_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
compose_file=${MARKETCLAW_COMPOSE_FILE:-$profile_dir/compose.yml}
project_name=${MARKETCLAW_COMPOSE_PROJECT_NAME:-marketclaw-shared-host-candidate}
dry_run=${MARKETCLAW_DRY_RUN:-false}
source_name=${MARKETCLAW_SOURCE:-rc5-current}

# Canonical release identity is supplied only through the release-aware contract.
# Legacy consumers receive derived values, never fallback defaults.
MARKETCLAW_EXPECTED_COMMIT=${MARKETCLAW_EXPECTED_REVISION-}
MARKETCLAW_EXPECTED_RELEASE_TAG=${MARKETCLAW_RELEASE_TAG-}
export MARKETCLAW_EXPECTED_COMMIT MARKETCLAW_EXPECTED_RELEASE_TAG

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

require_release_contract() {
  for variable in MARKETCLAW_RELEASE_TAG MARKETCLAW_IMAGE_DIGEST MARKETCLAW_EXPECTED_REVISION MARKETCLAW_IMAGE; do
    require_value "$variable"
  done
  # Reject control characters before grep: anchors alone match individual lines.
  case "$MARKETCLAW_RELEASE_TAG" in
    *[!v0-9.rc-]*) printf '%s\n' 'MARKETCLAW_RELEASE_TAG contains invalid characters' >&2; exit 1 ;;
  esac
  printf '%s' "$MARKETCLAW_RELEASE_TAG" | grep -Eq '^v[0-9]+\.[0-9]+\.[0-9]+(-rc[1-9][0-9]*)?$' || {
    printf '%s\n' 'MARKETCLAW_RELEASE_TAG must match v<major>.<minor>.<patch> or v<major>.<minor>.<patch>-rc<number>' >&2
    exit 1
  }
  printf '%s' "$MARKETCLAW_IMAGE_DIGEST" | grep -Eq '^sha256:[0-9a-f]{64}$' || {
    printf '%s\n' 'MARKETCLAW_IMAGE_DIGEST must be a complete lowercase sha256 digest' >&2
    exit 1
  }
  printf '%s' "$MARKETCLAW_EXPECTED_REVISION" | grep -Eq '^[0-9a-f]{40}$' || {
    printf '%s\n' 'MARKETCLAW_EXPECTED_REVISION must be a full lowercase Git SHA' >&2
    exit 1
  }
  require_immutable_image MARKETCLAW_IMAGE
  [ "${MARKETCLAW_IMAGE##*@}" = "$MARKETCLAW_IMAGE_DIGEST" ] || {
    printf '%s\n' 'MARKETCLAW_IMAGE digest does not match MARKETCLAW_IMAGE_DIGEST' >&2
    exit 1
  }
  if [ -n "${MARKETCLAW_RELEASE_ID-}" ] && [ "$MARKETCLAW_RELEASE_ID" != "$MARKETCLAW_RELEASE_TAG" ]; then
    printf '%s\n' 'MARKETCLAW_RELEASE_ID must equal MARKETCLAW_RELEASE_TAG' >&2
    exit 1
  fi
  # Derived metadata only; caller-supplied classification is never authoritative.
  case "$MARKETCLAW_RELEASE_TAG" in
    *-rc*) release_prerelease=true ;;
    *) release_prerelease=false ;;
  esac
}

verify_release_image_identity() {
  require_release_contract
  verify_repo_digest "$MARKETCLAW_IMAGE" "$MARKETCLAW_IMAGE_DIGEST"
  revision=$(docker image inspect "$MARKETCLAW_IMAGE" --format '{{index .Config.Labels "org.opencontainers.image.revision"}}')
  version=$(docker image inspect "$MARKETCLAW_IMAGE" --format '{{index .Config.Labels "org.opencontainers.image.version"}}')
  [ "$version" = "$MARKETCLAW_RELEASE_TAG" ] || {
    printf 'releaseIdentity=FAIL field=oci-version expected=%s actual=%s\n' "$MARKETCLAW_RELEASE_TAG" "$version" >&2
    exit 1
  }
  [ "$revision" = "$MARKETCLAW_EXPECTED_REVISION" ] || {
    printf 'releaseIdentity=FAIL field=oci-revision expected=%s actual=%s\n' "$MARKETCLAW_EXPECTED_REVISION" "$revision" >&2
    exit 1
  }
  printf 'releaseIdentity=PASS tag=%s revision=%s digest=%s\n' "$MARKETCLAW_RELEASE_TAG" "$MARKETCLAW_EXPECTED_REVISION" "$MARKETCLAW_IMAGE_DIGEST"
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

require_port_number() {
  variable=$1
  require_value "$variable"
  eval "value=\${$variable}"
  if ! printf '%s' "$value" | grep -Eq '^[0-9]{2,5}$' || [ "$value" -lt 1024 ] || [ "$value" -gt 65535 ]; then
    printf '%s must be an unprivileged TCP port\n' "$variable" >&2
    exit 1
  fi
}

loopback_listener_count() {
  port=$1
  ss -H -ltn | awk -v expected="127.0.0.1:$port" '$4 == expected { count += 1 } END { print count + 0 }'
}

require_container_healthy() {
  container=$1
  running=$(docker inspect --format '{{.State.Running}}' "$container")
  health=$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}missing{{end}}' "$container")
  [ "$running" = true ] && [ "$health" = healthy ] || {
    printf 'topologyGate=FAIL container=%s running=%s health=%s\n' "$container" "$running" "$health" >&2
    exit 1
  }
}

require_loopback_binding() {
  container=$1
  port=$2
  binding=$(docker inspect --format '{{json .HostConfig.PortBindings}}' "$container")
  printf '%s' "$binding" | grep -Fq "\"HostIp\":\"127.0.0.1\",\"HostPort\":\"$port\"" || {
    printf 'topologyGate=FAIL container=%s expectedLoopbackPort=%s\n' "$container" "$port" >&2
    exit 1
  }
}

require_topology_contract() {
  for variable in MARKETCLAW_ACTIVE_PORT MARKETCLAW_ROLLBACK_PORT MARKETCLAW_CANDIDATE_PORT MARKETCLAW_OCCUPIED_DARK_PORT MARKETCLAW_ACTIVE_APP_CONTAINER MARKETCLAW_ACTIVE_CADDY_CONTAINER MARKETCLAW_OCCUPIED_DARK_CADDY_CONTAINER MARKETCLAW_ACTIVE_IMAGE_ID MARKETCLAW_ACTIVE_STORAGE_VOLUME MARKETCLAW_TOPOLOGY_VHOST_SHA256 MARKETCLAW_MIGRATED_VHOST_SHA256; do
    require_value "$variable"
  done
  for variable in MARKETCLAW_ACTIVE_PORT MARKETCLAW_ROLLBACK_PORT MARKETCLAW_CANDIDATE_PORT MARKETCLAW_OCCUPIED_DARK_PORT; do require_port_number "$variable"; done
  for variable in MARKETCLAW_ACTIVE_APP_CONTAINER MARKETCLAW_ACTIVE_CADDY_CONTAINER MARKETCLAW_OCCUPIED_DARK_CADDY_CONTAINER MARKETCLAW_ACTIVE_STORAGE_VOLUME; do require_exact_identifier "$variable"; done
  printf '%s' "$MARKETCLAW_ACTIVE_IMAGE_ID" | grep -Eq '^sha256:[0-9a-f]{64}$' || { printf '%s\n' 'MARKETCLAW_ACTIVE_IMAGE_ID must be a complete lowercase image ID' >&2; exit 1; }
  for value in "$MARKETCLAW_TOPOLOGY_VHOST_SHA256" "$MARKETCLAW_MIGRATED_VHOST_SHA256"; do printf '%s' "$value" | grep -Eq '^[0-9a-f]{64}$' || { printf '%s\n' 'topology vhost hashes must be complete lowercase SHA-256 values' >&2; exit 1; }; done
  [ "$MARKETCLAW_ACTIVE_PORT" = "$MARKETCLAW_ROLLBACK_PORT" ] || { printf '%s\n' 'rollback port must equal the sealed active production port' >&2; exit 1; }
  [ "$MARKETCLAW_CANDIDATE_PORT" != "$MARKETCLAW_ACTIVE_PORT" ] && [ "$MARKETCLAW_CANDIDATE_PORT" != "$MARKETCLAW_OCCUPIED_DARK_PORT" ] && [ "$MARKETCLAW_ACTIVE_PORT" != "$MARKETCLAW_OCCUPIED_DARK_PORT" ] || {
    printf '%s\n' 'active, candidate, and occupied dark-slot ports must be distinct' >&2
    exit 1
  }
}

verify_active_rollback_target() {
  require_topology_contract
  [ "$(loopback_listener_count "$MARKETCLAW_ACTIVE_PORT")" = 1 ] || { printf 'topologyGate=FAIL activePort=%s listenerCountMismatch=true\n' "$MARKETCLAW_ACTIVE_PORT" >&2; exit 1; }
  require_container_healthy "$MARKETCLAW_ACTIVE_APP_CONTAINER"
  require_container_healthy "$MARKETCLAW_ACTIVE_CADDY_CONTAINER"
  require_loopback_binding "$MARKETCLAW_ACTIVE_CADDY_CONTAINER" "$MARKETCLAW_ACTIVE_PORT"
  active_image=$(docker inspect --format '{{.Image}}' "$MARKETCLAW_ACTIVE_APP_CONTAINER")
  [ "$active_image" = "$MARKETCLAW_ACTIVE_IMAGE_ID" ] || { printf 'topologyGate=FAIL activeImageDrift expected=%s actual=%s\n' "$MARKETCLAW_ACTIVE_IMAGE_ID" "$active_image" >&2; exit 1; }
  active_storage=$(docker inspect --format '{{range .Mounts}}{{if eq .Destination "/opt/marketclaw/storage"}}{{.Name}}{{end}}{{end}}' "$MARKETCLAW_ACTIVE_APP_CONTAINER")
  [ "$active_storage" = "$MARKETCLAW_ACTIVE_STORAGE_VOLUME" ] || { printf 'topologyGate=FAIL activeStorageDrift expected=%s actual=%s\n' "$MARKETCLAW_ACTIVE_STORAGE_VOLUME" "$active_storage" >&2; exit 1; }
  curl -fsS --max-time 15 "http://127.0.0.1:$MARKETCLAW_ACTIVE_PORT/api/health" >/dev/null
}

verify_predeploy_vhost() {
  [ "${MARKETCLAW_DEPLOYMENT_PHASE-}" = predeploy ] || { printf '%s\n' 'deployment must start in predeploy phase' >&2; exit 1; }
  verify_topology_vhost
}

verify_topology_vhost() {
  require_topology_contract
  require_marketclaw_path MARKETCLAW_NGINX_VHOST_PATH
  require_marketclaw_path MARKETCLAW_NGINX_UPSTREAM_PATH
  # Explicit function arguments are used only for a script-owned state transition.
  # Entry points require both environment values; there is no file-derived default.
  topology_phase=${1-${MARKETCLAW_DEPLOYMENT_PHASE-}}
  topology_expected=${2-${MARKETCLAW_EXPECTED_ACTIVE_PORT-}}
  node "$profile_dir/tools/nginx-upstream-transform.js" verify-named "$MARKETCLAW_NGINX_VHOST_PATH" "$MARKETCLAW_NGINX_UPSTREAM_PATH" "$MARKETCLAW_ACTIVE_PORT" "$MARKETCLAW_TOPOLOGY_VHOST_SHA256" "$MARKETCLAW_MIGRATED_VHOST_SHA256" "$MARKETCLAW_CANDIDATE_PORT" "$MARKETCLAW_ROLLBACK_PORT" "$MARKETCLAW_OCCUPIED_DARK_PORT" "$topology_phase" "$topology_expected"
}

verify_sealed_predeploy_topology() {
  verify_predeploy_vhost
  verify_deployment_topology
}

verify_deployment_topology() {
  verify_topology_vhost
  verify_active_rollback_target
  [ "$(loopback_listener_count "$MARKETCLAW_OCCUPIED_DARK_PORT")" = 1 ] || { printf 'topologyGate=FAIL darkPort=%s listenerCountMismatch=true\n' "$MARKETCLAW_OCCUPIED_DARK_PORT" >&2; exit 1; }
  require_container_healthy "$MARKETCLAW_OCCUPIED_DARK_CADDY_CONTAINER"
  require_loopback_binding "$MARKETCLAW_OCCUPIED_DARK_CADDY_CONTAINER" "$MARKETCLAW_OCCUPIED_DARK_PORT"
  case "$topology_phase" in
    predeploy) require_loopback_port_free ;;
    candidate-started|pre-cutover|post-cutover|acceptance) verify_candidate_topology ;;
    rollback|post-rollback) : ;; # A failed candidate must never block rollback.
  esac
  printf 'topologyGate=PASS phase=%s activePort=%s rollbackPort=%s darkPort=%s candidatePort=%s vhostSha256=%s\n' "$topology_phase" "$topology_expected" "$MARKETCLAW_ROLLBACK_PORT" "$MARKETCLAW_OCCUPIED_DARK_PORT" "$MARKETCLAW_CANDIDATE_PORT" "$MARKETCLAW_TOPOLOGY_VHOST_SHA256"
}

verify_candidate_topology() {
  caddy_container=$(compose ps -q caddy)
  app_container=$(compose ps -q app)
  [ -n "$caddy_container" ] && [ -n "$app_container" ] || { printf '%s\n' 'candidateGate=FAIL candidate-containers-missing' >&2; exit 1; }
  require_container_healthy "$app_container"
  require_container_healthy "$caddy_container"
  require_loopback_binding "$caddy_container" "$MARKETCLAW_CANDIDATE_PORT"
  candidate_image=$(docker inspect --format '{{.Image}}' "$app_container")
  expected_image=$(docker image inspect --format '{{.Id}}' "$MARKETCLAW_IMAGE")
  [ "$candidate_image" = "$expected_image" ] || { printf 'candidateGate=FAIL imageIdMismatch expected=%s actual=%s\n' "$expected_image" "$candidate_image" >&2; exit 1; }
  curl -fsS --max-time 15 "http://127.0.0.1:$MARKETCLAW_CANDIDATE_PORT/api/health" >/dev/null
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
  case "$source_name" in rc5-current|rc8-current|verified-active) ;; *) printf 'unsupported source: %s\n' "$source_name" >&2; exit 1 ;; esac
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
    verified-active)
      require_topology_contract
      for variable in MARKETCLAW_SHARED_DATABASE_CONTAINER MARKETCLAW_ACTIVE_CONFIG_REFERENCE; do require_value "$variable"; done
      require_exact_identifier MARKETCLAW_SHARED_DATABASE_CONTAINER
      require_absolute_path MARKETCLAW_ACTIVE_CONFIG_REFERENCE
      source_project=verified-active
      source_app_container=$MARKETCLAW_ACTIVE_APP_CONTAINER
      source_database_container=$MARKETCLAW_SHARED_DATABASE_CONTAINER
      source_compose_file=$MARKETCLAW_ACTIVE_CONFIG_REFERENCE
      source_env_file=
      source_storage_path=$MARKETCLAW_ACTIVE_STORAGE_VOLUME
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
  MARKETCLAW_SHARED_DATABASE_CONTAINER=$source_database_container bash "$profile_dir/scripts/sealed-readonly-query.sh" migration-count CANDIDATE_HEALTH_CHECK
}

image_migration_names() {
  compose exec -T app sh -eu -c '
    directory=/app/prisma/migrations
    [ -d "$directory" ] || { printf "%s\n" "image migration directory is missing" >&2; exit 1; }
    found=false
    for migration in "$directory"/*/migration.sql; do
      [ -f "$migration" ] || continue
      basename "$(dirname "$migration")"
      found=true
    done
    [ "$found" = true ] || { printf "%s\n" "image migration set is empty" >&2; exit 1; }
  ' | tr -d '\r' | LC_ALL=C sort
}

database_completed_migration_names() {
  MARKETCLAW_SHARED_DATABASE_CONTAINER=$source_database_container bash "$profile_dir/scripts/sealed-readonly-query.sh" migration-names CANDIDATE_HEALTH_CHECK
}

database_migration_exception_counts() {
  MARKETCLAW_SHARED_DATABASE_CONTAINER=$source_database_container bash "$profile_dir/scripts/sealed-readonly-query.sh" migration-exception-counts CANDIDATE_HEALTH_CHECK
}

prisma_migration_status() {
  compose exec -T app npx prisma migrate status --schema=/app/prisma/schema.prisma
}

validate_migration_sets() {
  expected_file=$1
  database_file=$2
  failed_count=$3
  unfinished_count=$4
  rolled_back_count=$5
  [ -s "$expected_file" ] || { printf '%s\n' 'migrationGate=FAIL image-migration-set-empty' >&2; exit 1; }
  expected_count=$(wc -l < "$expected_file" | tr -d ' ')
  database_count=$(wc -l < "$database_file" | tr -d ' ')
  unique_expected_count=$(LC_ALL=C sort -u "$expected_file" | wc -l | tr -d ' ')
  [ "$expected_count" = "$unique_expected_count" ] || { printf '%s\n' 'migrationGate=FAIL duplicate-image-migration-name' >&2; exit 1; }
  for value in "$failed_count" "$unfinished_count" "$rolled_back_count"; do
    printf '%s' "$value" | grep -Eq '^[0-9]+$' || { printf '%s\n' 'migrationGate=FAIL invalid-status-count' >&2; exit 1; }
  done
  [ "$failed_count" = 0 ] || { printf 'migrationGate=FAIL failed=%s\n' "$failed_count" >&2; exit 1; }
  [ "$unfinished_count" = 0 ] || { printf 'migrationGate=FAIL unfinished=%s\n' "$unfinished_count" >&2; exit 1; }
  [ "$rolled_back_count" = 0 ] || { printf 'migrationGate=FAIL rolledBack=%s\n' "$rolled_back_count" >&2; exit 1; }
  cmp -s "$expected_file" "$database_file" || {
    printf 'migrationGate=FAIL imageCount=%s databaseCount=%s setMismatch=true\n' "$expected_count" "$database_count" >&2
    exit 1
  }
  expected_hash=$(sha256sum "$expected_file" | awk '{print $1}')
  database_hash=$(sha256sum "$database_file" | awk '{print $1}')
  printf 'migrationGate=PASS migrationCount=%s expectedNamesHash=%s databaseNamesHash=%s\n' "$expected_count" "$expected_hash" "$database_hash"
}

print_plan() {
  printf 'dryRun=true source=%s profile=SHARED_HOST_NGINX_COMPAT steps=%s\n' "$source_name" "$1"
}

capacity_gate() {
  capacity_snapshot=$(df -Pk /) || { printf '%s\n' 'capacityGate=FAIL df unavailable' >&2; exit 1; }
  available_kb=$(printf '%s\n' "$capacity_snapshot" | awk 'NR==2 {print $4}')
  used_percent=$(printf '%s\n' "$capacity_snapshot" | awk 'NR==2 {gsub(/%/,"",$5); print $5}')
  case "$available_kb:$used_percent" in *[!0-9:]*|:*|*:) printf '%s\n' 'capacityGate=FAIL invalid df result' >&2; exit 1 ;; esac
  [ "$available_kb" -ge 36700160 ] && [ "$used_percent" -le 70 ] || {
    printf 'capacityGate=FAIL freeKB=%s diskUsagePercent=%s\n' "$available_kb" "$used_percent" >&2
    exit 1
  }
  printf 'capacityGate=PASS freeKB=%s diskUsagePercent=%s\n' "$available_kb" "$used_percent"
}

require_loopback_port_free() {
  require_port_number MARKETCLAW_CANDIDATE_PORT
  listener_count=$(loopback_listener_count "$MARKETCLAW_CANDIDATE_PORT")
  if [ "$listener_count" != 0 ]; then
    printf 'portGate=FAIL port=%s listenerCount=%s already-listening\n' "$MARKETCLAW_CANDIDATE_PORT" "$listener_count" >&2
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
  expected=${2:-${image_ref##*@}}
  docker image inspect "$image_ref" --format '{{json .RepoDigests}}' | grep -Fq "@$expected"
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
  if [ "$image_ref" = "${MARKETCLAW_IMAGE-}" ]; then verify_release_image_identity; fi
}
