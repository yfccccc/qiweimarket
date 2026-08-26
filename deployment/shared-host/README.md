# Shared-host RC8 profile

This directory is the only approved `SHARED_HOST_NGINX_COMPAT` implementation. It is limited to `market.zhengmu.cn` on the existing shared host.

The Compose project starts RC8 at `127.0.0.1:3210` without stopping RC5 at `127.0.0.1:3202`. It contains only the application and internal Caddy. The application joins the explicitly configured existing RC5 database network and reuses that MarketClaw PostgreSQL database; this profile must not create a second writable PostgreSQL or Redis service. Caddy uses HTTP only, disables automatic HTTPS and its administration API, and never owns host ports 80/443.

The Nginx files are review templates, not instructions to edit production during a release build. The transformer accepts exactly the reviewed 22-location RC5 fixture and migrates it to one named upstream idempotently. Use `upstream-rc8.conf` only after loopback verification; use `upstream-rc5-rollback.conf` for rollback. Snapshot the exact target vhost and active upstream, run `nginx -t`, and verify the rollback command before any controlled reload.

Formal operations are restricted to the scripts in `scripts/`: snapshot, deploy, verify/health-check, backup, restore, and rollback. Nginx migration and offline image preparation are controlled deploy substeps, not general administration tools. Set `MARKETCLAW_DRY_RUN=true` to print the bounded plan without changing state. Environment examples contain names only; production values remain outside Git.
