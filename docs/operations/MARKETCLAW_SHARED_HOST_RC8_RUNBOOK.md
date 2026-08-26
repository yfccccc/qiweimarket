# MarketClaw RC8 shared-host compatibility runbook

This runbook applies only to `market.zhengmu.cn` under `SHARED_HOST_NGINX_COMPAT`. RC8 keeps the accepted RC7 application baseline and nine Prisma migrations. The shared profile creates only an application container and loopback-only internal Caddy; both RC5 and RC8 connect to the same existing MarketClaw PostgreSQL database through its exact configured external Docker network. A second writable PostgreSQL or Redis instance is prohibited.

## Release and maintenance gates

RC8 must first pass local lint, typecheck, acceptance tests, build, GitHub pull-request checks, Release Gate, and immutable Release verification. Record the approved commit, tag, digest, SBOM and provenance before maintenance. Do not build or edit application source on the server.

Before any reload, require free root-disk space of at least 35 GB and use of at most 70%, with alerts for free space below 25 GB or usage at or above 80%. Create an off-host database backup with SHA-256 verification, restore it to a temporary database, verify the table count, and drop the temporary database. `snapshot.sh` and `backup.sh` default to `--source rc5-current`; after cutover they also accept `--source rc8-current`. Resource discovery is by exact configured names only and environment reports contain names, never values.

Snapshot the precise target vhost, current upstream state, container image identities, mounts, compose file, environment names, PM2 service classifications, disk, memory and listening ports. PM2 recovery uses the snapshot's `required` names only. `maxia-market` is classified as removed and is never hardcoded as a required service. If a required 3301 service was present and healthy in the snapshot, use the existing reviewed PM2 recovery path (`pm2 resurrect`) and verify only that named service.

## Image acquisition

Direct acquisition uses the immutable RC8 digest, bounded timeout and retries, existing layer reuse, RepoDigest verification, and OCI revision/version label checks. If the host cannot pull reliably, use the controlled offline deploy substep: pull on the approved local machine, verify RepoDigest, `docker save`, calculate SHA-256, generate the identity manifest, transfer with SCP, verify the server copy, `docker load`, verify RepoDigest and OCI labels again, then delete the temporary transfer files. Never use `docker build` on production and never use a floating tag.

## Blue/green sequence

1. Run RC5-source snapshot and backup/restore verification. Keep RC5 healthy at `127.0.0.1:3202`.
2. Transform the reviewed production-like vhost fixture only when it contains exactly 22 inline RC5 proxy targets. Install the named upstream initially pointing to RC5, run `nginx -t`, reload, and verify RC5. The transformation is idempotent and restores both exact target files if validation fails.
3. Start RC8 app and Caddy at `127.0.0.1:3210` without changing the public upstream. Verify public `/api/health`, unauthenticated `/api/build-info` returns 401, authenticated ADMIN can read build identity, roles/session/logout/tenant isolation, digest, nine migrations, two-client shared-database visibility, and restart recovery.
4. After explicit cutover approval, atomically replace only the MarketClaw upstream with `upstream-rc8.conf`, run `nginx -t`, reload, perform browser acceptance, and observe for 900 seconds.

Rollback works even when RC8 is absent: atomically restore `upstream-rc5-rollback.conf`, run `nginx -t`, reload, and verify RC5 `/api/health`. It must not touch another vhost, shared global settings, certificates, DNS, another PM2 process, or another database.
