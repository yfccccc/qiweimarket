#!/usr/bin/env bash
set -Eeuo pipefail

: "${MARKETCLAW_EXPECTED_COMMIT:?required}"
: "${MARKETCLAW_EXPECTED_RELEASE_TAG:?required}"
: "${MARKETCLAW_EXPECTED_IMAGE_DIGEST:?required}"

[[ "$MARKETCLAW_EXPECTED_COMMIT" =~ ^[0-9a-f]{40}$ ]] || { echo 'invalid expected commit' >&2; exit 2; }
[[ "$MARKETCLAW_EXPECTED_IMAGE_DIGEST" =~ ^sha256:[0-9a-f]{64}$ ]] || { echo 'invalid expected image digest' >&2; exit 2; }

verify_url() {
  local url="$1"
  local payload
  payload="$(curl -fsS --max-time 20 "$url")"
  node -e "const fs=require('fs');const v=JSON.parse(fs.readFileSync(0,'utf8'));const c=process.argv[1],t=process.argv[2];if(v.service!=='marketclaw'||v.commit!==c||v.buildId!==c.slice(0,12)||v.releaseTag!==t||v.source!=='release-artifact')process.exit(1)" "$MARKETCLAW_EXPECTED_COMMIT" "$MARKETCLAW_EXPECTED_RELEASE_TAG" <<<"$payload"
}

container_image="$(docker inspect --format '{{.Config.Image}}' marketclaw-shared-host-internal-pilot-app-1)"
[[ "$container_image" == *@"$MARKETCLAW_EXPECTED_IMAGE_DIGEST" ]] || { echo 'running image digest mismatch' >&2; exit 3; }
verify_url http://127.0.0.1:3202/api/build-info

case "${1:-direct}" in
  direct) ;;
  public)
    verify_url https://market.zhengmu.cn/api/build-info
    code="$(curl -sS -o /dev/null --max-time 20 -w '%{http_code}' https://market.zhengmu.cn/login)"
    [[ "$code" == '200' ]] || { echo "public login returned $code" >&2; exit 4; }
    ;;
  *) echo 'usage: health-check.sh {direct|public}' >&2; exit 2 ;;
esac

echo "HEALTH_GATE=PASS public=$([[ ${1:-direct} == public ]] && echo true || echo false) buildInfo=true digest=true"
