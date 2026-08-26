# Shared-host RC7 profile

This directory is the only approved `SHARED_HOST_NGINX_COMPAT` implementation. It is limited to `market.zhengmu.cn` on the existing shared host.

The Compose project starts RC7 at `127.0.0.1:3210` without stopping RC5 at `127.0.0.1:3202`. The application and PostgreSQL remain inside the profile's internal Docker network. The internal Caddy uses HTTP only, disables automatic HTTPS and its administration API, and never owns host ports 80/443.

The Nginx files are review templates, not instructions to edit production during a release build. `active-upstream.conf` is the single blue/green switch: use `upstream-rc7.conf` only after loopback verification; use `upstream-rc5-rollback.conf` for rollback. Snapshot the exact target vhost and active upstream, run `nginx -t`, and verify the rollback command before any controlled reload.

Formal operations are restricted to the scripts in `scripts/`: snapshot, deploy, verify/health-check, backup, restore, and rollback. Set `MARKETCLAW_DRY_RUN=true` to print the bounded plan without changing state. Environment examples contain names only; production values remain outside Git.
