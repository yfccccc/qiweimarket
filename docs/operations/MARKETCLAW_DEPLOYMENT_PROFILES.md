# MarketClaw Deployment Profiles

## Controlled profiles

`STANDARD_DEDICATED_DEPLOYMENT` is the long-term default for a dedicated host. `compose.yml` and the root `Caddyfile` keep Caddy on public ports 80/443. The application, PostgreSQL, and Caddy images must be immutable digest references.

`SHARED_HOST_NGINX_COMPAT` is a narrow compatibility profile for `market.zhengmu.cn` on the existing shared production host. The public request path is:

`shared Nginx 80/443 -> 127.0.0.1:3210 internal Caddy -> app:3000 -> existing RC5 MarketClaw PostgreSQL`

The shared profile is stored under `deployment/shared-host/`. It does not authorize changes to any other vhost, shared Nginx global configuration, certificate, DNS record, process, database, or website. It does not introduce a general-purpose Nginx deployment option.

## Invariants

- Both profiles use the same approved application image digest.
- The shared Caddy publishes only `127.0.0.1:3210:80`, runs HTTP internally, disables automatic HTTPS, and disables its administration API.
- The application and database have no host port mapping. Redis is not part of the release architecture.
- Shared-host Compose contains only the approved release application and Caddy services. It joins an explicitly named existing MarketClaw database network and may not create a second writable database.
- RC9 starts dark at `127.0.0.1:3210` without changing the public upstream. Only after snapshot verification, the complete RC9 verification suite, and an observed real WeCom encrypted POST may the target vhost switch from RC5 `127.0.0.1:3202` to RC9 `127.0.0.1:3210`.
- Rollback switches only that MarketClaw upstream back to RC5, validates Nginx syntax, reloads it, and preserves the RC9 containers, storage, and logs.
- No production configuration may originate from an unreviewed server-side edit. Local tests, a GitHub pull request, and Release Gate approval are mandatory.

## Monitoring and storage gates

Deployment stops when free disk is below 35 GB or root filesystem use is above 70%. Operations must configure alerts for free disk below 25 GB and use above 80%. The existing CES agent may supply metrics, but any cloud-console alarm must be documented and verified without creating paid resources.

Database backups must be copied to approved off-host storage and checksum-verified. Temporary system-disk snapshots require an expiry and may not become a permanent backup archive.
