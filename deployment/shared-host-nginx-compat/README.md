# SHARED_HOST_NGINX_COMPAT

This profile is approved only for the existing shared production host and only for `market.zhengmu.cn`. The standard long-term profile remains `STANDARD_DEDICATED_DEPLOYMENT` with Caddy.

The profile reuses the existing `marketclaw-shared-host-internal-pilot` Compose project so that RC6 updates the current MarketClaw app without creating a second database. It never builds source on the server and accepts only an immutable `ghcr.io/yinuocheng123-cloud/marketclaw@sha256:...` image.

## Fixed boundary

- Target vhost: `/www/server/panel/vhost/nginx/market.zhengmu.cn.conf`.
- Target upstream: `127.0.0.1:3202`.
- Entry change: replace the existing server-level Basic Auth pair with the tracked `auth_basic off;` snippet.
- RC5 input vhost SHA-256: `3bfedb8d34c7a5817d843a232365f79d99cbbf4e03a4547f82c971c60eedaae3`.
- Approved output vhost SHA-256: `b8909ab56103f6be7d026fd93f35e5a002768301cb5faab50c943fe7d064f881`.
- No DNS, TLS, global Nginx, other vhost, other authentication, other service, or Skywood operation is permitted.

The two hashes make the entry change fail closed: if the live vhost differs by even one unrelated byte, deployment stops before writing or reload.

## Controlled order

1. Run local and GitHub release gates.
2. Set the secret-bearing `.env` on the host with mode `0600`; it is never committed.
3. `backup.sh` creates and verifies the app, database and exact target-vhost snapshot.
4. `restore.sh verify <snapshot>` proves the rollback inputs are readable.
5. `deploy.sh preflight`, `pull`, `apply-app`, then `verify-app` deploy the immutable RC6 digest.
6. Only after application authentication and role checks pass, run `deploy.sh apply-entry-auth <snapshot>`.
7. Run `health-check.sh public` at T+0, T+1 and T+5 and observe for at least 900 seconds.

Any failed gate stops the sequence. A failed entry change restores the exact vhost snapshot, runs the syntax check again, reloads, and exits non-zero.
