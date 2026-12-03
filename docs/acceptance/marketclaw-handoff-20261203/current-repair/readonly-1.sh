(
set -euo pipefail
test "$(hostname)" = ecs-197424
hostname
date -u
set -- $(docker ps -q --no-trunc --filter 'name=^/marketclaw.*-app-1$')
test "$#" = 1
c=$1
docker inspect -f '{{.Id}} {{.Name}} {{.Image}} {{.State.Status}} {{.State.StartedAt}} {{.RestartCount}}' "$c"
docker image inspect -f '{{.Id}} {{json .RepoDigests}} version={{index .Config.Labels "org.opencontainers.image.version"}} commit={{index .Config.Labels "org.opencontainers.image.revision"}}' "$(docker inspect -f '{{.Image}}' "$c")"
df -h / /opt/marketclaw /var/lib/docker
df -i /
docker image ls --no-trunc --digests ghcr.io/yinuocheng123-cloud/marketclaw
find -P /opt/marketclaw/backups -maxdepth 3 -type f \( -name '*.dump' -o -name '*.sql*' -o -name '*.tar*' -o -name 'SHA256SUMS' \) -printf '%TY-%Tm-%TdT%TH:%TM:%TS %s %p\n' -exec sha256sum -- {} +
find -P /opt/marketclaw/release-artifacts -maxdepth 2 -name '*5e210618*' -printf '%y %s %p\n'
)
