# Shared-host topology-bound deployment profile

This directory is the only approved `SHARED_HOST_NGINX_COMPAT` implementation. It is limited to `market.zhengmu.cn` on the existing shared host. It never manages another vhost, Nginx global configuration, DNS, certificates, or unrelated services.

Every deployment requires a fresh read-only topology snapshot. The operator must seal the active, rollback, occupied dark-slot, and candidate loopback ports; active app and Caddy container names; active image ID; active storage volume; and the exact pre-migration and migrated MarketClaw vhost SHA-256 values. No port has a silent release-specific default. The active and rollback ports must match, while the candidate and occupied dark-slot ports must be distinct. Drift fails before the image is pulled or a candidate is started.

The Compose project starts only the candidate application and internal Caddy. Its Caddy binds `127.0.0.1:${MARKETCLAW_CANDIDATE_PORT}`. The application joins the explicitly configured existing MarketClaw database network and reuses the sealed active MarketClaw storage volume. This profile must not create a second writable PostgreSQL or Redis service. Caddy uses HTTP only, disables automatic HTTPS and its administration API, and never owns host ports 80/443.

The Nginx transformer accepts exactly 22 inline references to the sealed active port and migrates them to one named MarketClaw-only upstream. The generated upstream initially points to the verified rollback port. On hosts that globally include the vhost directory with `*.conf`, the explicit `MARKETCLAW_NGINX_UPSTREAM_PATH` must use a non-matching exact path such as `marketclaw-active-upstream.inc`; otherwise Nginx would parse the named upstream both globally and through the vhost include. `switch-candidate` is accepted only while the old active containers, occupied dark slot, candidate containers, image identity, loopback bindings, vhost hash, and current rollback upstream all still match the snapshot. `rollback-verified` always targets the sealed pre-deployment active port. Static RC5/RC8 upstream templates are intentionally removed.

Required sequence:

1. Create and hash a read-only topology snapshot; confirm the candidate port is unoccupied.
2. Run `snapshot.sh --source verified-active` and `backup.sh --source verified-active`; verify the database restore drill and retain the backup.
3. Run `deploy.sh`; it does not change public traffic.
4. Complete application, migration, tenant, permission, write-boundary, route, and browser gates against the candidate loopback URL.
5. Run `nginx-atomic.sh migrate`; this introduces the named upstream while traffic remains on the verified rollback port.
6. Revalidate both slots, then run `nginx-atomic.sh switch-candidate` once.
7. Observe. If any rollback condition occurs, run `rollback.sh`; it atomically restores the verified active port and performs its health check.

The observation gate treats server-to-public-DNS hairpin traffic as a diagnostic path, never as the sole rollback signal. A single path anomaly requires exactly one multi-path diagnostic recheck. Candidate-direct failure, two independent path failures, two consecutive external-public failures, authentication or core-route failure, database refusal or P2037, candidate restart, new 5xx/application errors, or any tenant, leakage, deduplication, or manual-send boundary failure remains fail closed. Security-boundary failures are not retried. `observe.sh` consumes redacted observation snapshots, delegates the deterministic decision to `tools/observation-decision.js`, and can invoke only the existing verified RC11 rollback path after the explicit rollback approval token is present.

`security-boundary-acceptance.sh` is the canonical synthetic security harness. Application role assertions use `/api/admin`, not the public `/admin` page: the shared-host edge intentionally protects that page with Basic Auth before the request reaches MarketClaw. When an edge URL is supplied, the harness records the expected `/admin` 401 Basic challenge as `EDGE_ADMIN_BASIC_AUTH_EXPECTED` with `failure_reached_rc13=false`; it must never map that response to tenant, Fixture, or manual-send application failures. Correct-Origin and no-Origin Studio calls are separate one-shot assertions, and the harness keeps Session values only in its mode-700 temporary directory.

The rollback entry and its observer caller invoke nested shell files explicitly through `sh`, so an LF package cannot depend on an accidentally preserved execute bit. `rollback.sh` rejects any target other than sealed RC11 `127.0.0.1:3212`. If the active upstream already contains exactly that sole server, rollback performs only the RC11 health check and reports `upstreamChanged=false nginxReloaded=false`; a nested rollback failure propagates nonzero and cannot print `rollback=PASS`.

Formal operations are restricted to the scripts in `scripts/`: snapshot, deploy, verify/health-check, backup, restore, and rollback. Nginx migration and offline image preparation are controlled deploy substeps, not general administration tools. Set `MARKETCLAW_DRY_RUN=true` to print the bounded plan without changing state. Environment examples contain names only; production values and temporary credentials remain outside Git.
