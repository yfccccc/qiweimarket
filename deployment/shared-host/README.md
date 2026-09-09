# Shared-host topology-bound deployment profile

## Approved v1.0.0 application identity

The execution package now binds only tag `v1.0.0`, commit
`dab102e2127df62e17d8a2f7fb8b257538d303ac` and image
`ghcr.io/yinuocheng123-cloud/marketclaw@sha256:b15da26e9e2dfcd279ff3ec680dbf07617ce014795d3966d5d6ab900b21f7fd7`.
The annotated tag object is `6917134b1128248dbf3bad57ee89e90e10c67b93`;
it is distinct from the peeled application commit. GitHub Release is not required:
its ID, URL and commit are explicitly NOT_APPLICABLE, with no Release creation step.
The wrapper source commit remains independently bound to reviewed deployment code.

The original metadata comes from successful push run 34329890228, artifact
10095389343. Its ZIP digest is
`sha256:4ba78f1ade7b9e4357869bf13fc56c2726450cc0c1b7c8ff86242723fd09a549`.
Three independent downloads match the API digest. Existing legacy-named identity
and embedded ZIP paths are retained to avoid changing execution entry paths;
their contents, artifact IDs and all hashes identify the approved v1.0.0 object.
The verifier, provenance builder and extracted-package verifier reject mismatched
Tag, tag object, application commit, digest or external identity records.
No application image is built by this contract repair.

This increment follows NEXT_SHARP_SECURITY_PATCH_V1, TOPOLOGY_RECOVERY_CHAIN_V1
and DYNAMIC_TOPOLOGY_STATE_CONTRACT_V1: preserve the accepted product and full
phase-aware topology/recovery gates. The directly relevant release-manifest
identity contract is updated from the old RC13 object to the published v1.0.0
Actions artifact. No topology, migration, production or business acceptance is
performed by the local identity/package regression tests.


Local validation of this identity increment: 35 release-authority fault cases,
19 package-provenance fault cases, two deterministic successful package builds,
package-only clean-room verification and 23 runtime-closure cases all pass.
Scope guard and the changed-file secret-pattern scan pass. The full Windows
shared-host suite was stopped during the unchanged, slow topology regression;
it is not recorded as a pass. The existing Linux PR CI remains the full gate.
No P0 rerun, application image rebuild, Release creation or production access
was performed locally. This repair stops before merge and production activation.

## Immutable execution root and noexec window state

Production uses two disjoint roots. `MARKETCLAW_PACKAGE_EXEC_ROOT` must resolve below `/opt/marketclaw/execution-packages`, be root-owned, non-symlinked, non-writable by group/other, and reside on an exec-capable mount. It contains the authorized archive, external Manifest and extracted `marketclaw-final-package`; `execution-root-contract.sh verify` revalidates every archive hash, size, mode, owner and Authority before writing an attestation.

`MARKETCLAW_WINDOW_STATE_ROOT` must resolve to the current `/run/marketclaw-rc13-*` directory, be `root:root 0700`, and reside on a `noexec` mount. It stores only state, locks, PID files, redacted evidence and minimum-permission temporary data. Executable files in this root are rejected. All production entries are launched through `scripts/execute-package-entry.sh` as direct executables resolved beneath the verified package root. No package script is extracted to or interpreted from `/run`; remount, chmod bypass and onsite copies are forbidden. Success, blocked and rollback finalizers invoke sealed `cleanup-window-state.sh`; it rechecks the attested contract, deletes only the exact state root without following symlinks or crossing mounts, and never invokes Docker or touches images, volumes, networks or another window.

This directory is the only approved `SHARED_HOST_NGINX_COMPAT` implementation. It is limited to `market.zhengmu.cn` on the existing shared host. It never manages another vhost, Nginx global configuration, DNS, certificates, or unrelated services.

Every deployment requires a fresh read-only topology snapshot. The operator must seal the active, rollback, occupied dark-slot, and candidate loopback ports; active app and Caddy container names; active image ID; active storage volume; and the exact pre-migration and migrated MarketClaw vhost SHA-256 values. No port has a silent release-specific default. The active and rollback ports must match, while the candidate and occupied dark-slot ports must be distinct. Drift fails before the image is pulled or a candidate is started.

The current production source profile is exclusively `NAMED_RC11_V1`. It binds
the reviewed full vhost bytes (8 HTTP and 14 HTTPS references to `marketclaw_active`),
both exact preprod include contents and their literal source paths, and the single
upstream file targeting the phase's explicitly expected loopback port. Both snapshot hash inputs must equal
the reviewed named vhost hash. `verify-named` in `tools/nginx-upstream-transform.js`
is a read-only verifier; backup/deploy/snapshot call it before their dry-run exit,
and real checks call the same verifier before and after transitions. Offline dry-runs need a byte-exact
snapshot directory containing the vhost, sibling upstream and `includes/` files.
Symlinked sources, missing files or any source-byte change fail. Only the checked
configuration files are read; certificate keys and auth files are never opened.
This intentionally freezes the complete reviewed configuration, including preserved
non-release routes. A new source snapshot requires explicit review; supplying a new
hash alone cannot authorize it. Existing inline migration conversion and historical
fixtures remain, but there is no automatic inline fallback in the production gate.

The Compose project starts only the candidate application and internal Caddy. Its Caddy binds `127.0.0.1:${MARKETCLAW_CANDIDATE_PORT}`. The application joins the explicitly configured existing MarketClaw database network and reuses the sealed active MarketClaw storage volume. This profile must not create a second writable PostgreSQL or Redis service. Caddy uses HTTP only, disables automatic HTTPS and its administration API, and never owns host ports 80/443.

Historical inline conversion fixtures remain testable, but production `migrate`
only verifies an already approved named topology without mutation. It cannot
authorize legacy inline configuration. `switch-candidate` validates the old active
containers, dark slot, candidate containers/image, loopback bindings and complete
source hashes before writing the sole candidate target. The same exact gate runs
before reload and after reload; failure restores the saved configuration.

Supply `MARKETCLAW_DEPLOYMENT_PHASE` and `MARKETCLAW_EXPECTED_ACTIVE_PORT` alongside
the existing verified round context. Neither has a default or a file-derived value.
`MARKETCLAW_ACTIVE_PORT` retains its meaning as the round's **initial** current port,
bound to the existing active container/image/storage identities; do not overwrite it
after cutover. Candidate and rollback ports come from that same verified context.
Ports must be canonical decimal integers in 1024..65535; initial=rollback, and
initial/candidate/dark must be distinct. A numeric value outside this context fails.

| Phase | Required expected active port |
| --- | --- |
| `predeploy`, `candidate-started`, `pre-cutover` | `MARKETCLAW_ACTIVE_PORT` |
| `post-cutover`, `acceptance`, `rollback` | `MARKETCLAW_CANDIDATE_PORT` |
| `post-rollback` | `MARKETCLAW_ROLLBACK_PORT` |

Backup and snapshot use this same state-aware gate for `verified-active`; their
source container remains the preserved initial object and database/storage remain
shared within MarketClaw. Real checks require a free candidate port only in
`predeploy`, require candidate health while running/cut over, and never require a
failed candidate to be healthy during rollback. Deploy accepts only `predeploy`
and rechecks `candidate-started` after startup. Cutover accepts `candidate-started`
or `pre-cutover`; rollback accepts `rollback` or `post-rollback`. The operator must
declare the latter explicitly for an already-restored no-op; file contents cannot
self-authorize a phase. All ports are restricted to the literal `127.0.0.1` target.

Required sequence:

1. Create and hash a read-only topology snapshot; confirm the candidate port is unoccupied.
2. Run `snapshot.sh --source verified-active` and `backup.sh --source verified-active`; verify the database restore drill and retain the backup.
3. Run `deploy.sh`; it does not change public traffic.
4. Complete application, migration, tenant, permission, write-boundary, route, and browser gates against the candidate loopback URL.
5. Set phase `candidate-started`, expected initial port; recheck the unchanged named mapping.
6. Set phase `pre-cutover`, expected initial port; run `nginx-atomic.sh switch-candidate` once. Recheck with phase `post-cutover`, expected candidate port.
7. Observe with phase `acceptance`, expected candidate port. For rollback set phase `rollback`, expected candidate port; run `rollback.sh`, then recheck with phase `post-rollback`, expected rollback port.

The observation gate treats server-to-public-DNS hairpin traffic as a diagnostic path, never as the sole rollback signal. A single path anomaly requires exactly one multi-path diagnostic recheck. Candidate-direct failure, two independent path failures, two consecutive external-public failures, authentication or core-route failure, database refusal or P2037, candidate restart, new 5xx/application errors, or any tenant, leakage, deduplication, or manual-send boundary failure remains fail closed. Security-boundary failures are not retried. `observe.sh` consumes redacted observation snapshots, delegates the deterministic decision to `tools/observation-decision.js`, and can invoke only the existing verified RC11 rollback path after the explicit rollback approval token is present.

Before any credential is generated or supplied, `candidate-transport-orchestrator.sh` must invoke `candidate-transport-preflight.sh` through explicit Bash and propagate its exact exit code. The preflight proves candidate-direct health, temporary Nginx configuration/start/PID/listener state, TLS/SNI, an unauthenticated `/admin` 401 and access-log correlation in that order. Listener readiness is bounded to at most 10 seconds and is a startup barrier, not a business-request retry. The preflight rejects credential or Cookie inputs and leaves a successful loopback-only edge running only in `AWAITING_SYNTHETIC_CREDENTIAL_CONFIRMATION`; any child nonzero or internal FAIL makes the outer result nonzero.

`security-boundary-acceptance.sh` is the canonical synthetic security harness. Application role assertions use `/api/admin`, not the public `/admin` page: the shared-host edge intentionally protects that page with Basic Auth before the request reaches MarketClaw. When an edge URL is supplied, the harness records the expected `/admin` 401 Basic challenge as `EDGE_ADMIN_BASIC_AUTH_EXPECTED` with `failure_reached_rc13=false`; it must never map that response to tenant, Fixture, or manual-send application failures. Correct-Origin and no-Origin Studio calls are separate one-shot assertions, and the harness keeps Session values only in its mode-700 temporary directory.

Temporary HTTPS acceptance edges must preserve the production Host and effective forwarding semantics (`Host=market.zhengmu.cn`, `X-Forwarded-Proto=https`, `X-Forwarded-Host=market.zhengmu.cn`, `X-Forwarded-Port=443`, plus the normal real-IP chain). If the temporary edge uses a generated Basic Auth file, the file must be readable by the configured Nginx worker group and every parent directory must be traversable by that group before `nginx -t` and reload. The regression test rejects the historical root-only `0600`/non-traversable layout and accepts the sealed `root:www 0640` file under group-traversable `0750` parents. Diagnostic access logs may include a non-sensitive request ID, upstream status and timings, but never Authorization, Cookie or Session values.

The rollback entry and observer invoke nested files explicitly through `sh`, so an
LF package cannot depend on a preserved execute bit. Rollback accepts only the
round's verified initial object/port. In explicit `post-rollback` phase, the complete
gate must confirm that sole target before the health-only no-op reports
`upstreamChanged=false nginxReloaded=false`. Nested failures propagate nonzero and
cannot print `rollback=PASS`. RC11/3212 is the last observed round, not a fixed rule.

Synthetic production-fixture staging must enter through `fixture-stage-observable.sh`. Production mode resolves the schema, canonical template, deterministic renderer and setup/counts/cleanup runner only through `fixtures/FIXTURE_ASSET_AUTHORITY.properties`; `MARKETCLAW_FIXTURE_SOURCE` and command-driver overrides are rejected. Absolute paths, traversal, symlinks, missing assets, hash drift, non-`example.invalid` identities, secret classes and external-send enablement fail before Basic Auth or database mutation. The renderer binds a canonical, secret-free instance to the fresh `change_window_id`, and its SHA-256 becomes a required Sealed Change Authority field.

The wrapper assigns a fixed stage and command identifier to every asset check, render/seal action, host action, candidate action and cleanup. It atomically replaces per-command JSON records, records start/completion time, source line, exit and pipeline statuses, and stores only a redacted diagnostic stream with its SHA-256. It never records a raw command, never invokes cutover, and runs four separately observable cleanup actions after any staging failure. Cleanup transactionally removes the exact window-bound synthetic identities, then proves a zero count before the host runtime is removed. Evidence from a failed change-window identifier is forensic-only and cannot be resumed. `LOCAL_TEST` may select an isolated command driver, but that compatibility mode is not a production runbook input.

`RUNTIME_DEPENDENCY_LOCK.properties` is the package runtime-closure authority. It inventories every package file, referenced environment name, declared host command and network endpoint as `EMBEDDED_SEALED`, `GENERATED_WITHIN_WINDOW`, `VERIFIED_HOST_PREREQUISITE`, or `VERIFIED_PRODUCTION_FACT`. Package construction and archive validation both regenerate the inventory and require zero forbidden or unknown dependencies. `tools/sealed-change-authority.js` derives its verdict from the archive, manifest, embedded provenance, Fixture Authority, runtime lock, window-bound instance and expiry; caller-supplied PASS/verdict fields are forbidden.

Final execution packages must be built from a clean detached worktree by `build-final-package.sh` (or its exit-preserving PowerShell controller). Production mode dynamically reads `HEAD` and requires it to equal the fetched `origin/main`; application identity comes only from `release/RC13_APPLICATION_IDENTITY_AUTHORITY.properties`. The archive embeds `PACKAGE_PROVENANCE.properties`, Fixture Authority and runtime dependency lock, uses a fixed source epoch plus deterministic tar/gzip settings, and is verified from its own contents before the archive is atomically named. Provenance binds the Fixture Authority and runtime-lock SHA-256 values. Any source, fixture, closure, provenance, manifest, mode, owner, child-process, cleanup, or rename failure leaves `packageBuild=FAIL`, a nonzero exit, and no final package. `tools/clean-room-package.js` performs the package-only verification, rendering, staging simulation and cleanup proof without a repository or old-window side input.

RC13 Release Manifest identity is independently sealed by `release/RELEASE_MANIFEST_IDENTITY_AUTHORITY.properties`. It distinguishes the GitHub Actions Artifact ZIP, its exact `release-build.json` member, the embedded raw copy and canonical JSON; it never compares hashes across these domains. `tools/verify-release-manifest-authority.js` reconstructs the embedded official ZIP offline and is mandatory in the builder, package verifier, clean room and Sealed Change Authority. `release/EXTERNAL_IDENTITY_OBJECT_LOCK.properties` closes the Tag, Release, verified Release Asset absence, Actions Artifact, OCI, registry, provenance, fixture and runtime-lock identities.

Formal operations are restricted to the scripts in `scripts/`: snapshot, deploy, verify/health-check, backup, restore, and rollback. Nginx migration and offline image preparation are controlled deploy substeps, not general administration tools. Set `MARKETCLAW_DRY_RUN=true` to print the bounded plan without changing state. Environment examples contain names only; production values and temporary credentials remain outside Git.

## Recovery after a rejected live upstream

Normal topology validation stays strict. A source-validated upstream mismatch is
reported with exit 42; unknown errors and source/context failures are not safe
recovery signals. `observe.sh` requires an explicit ROLLBACK decision before
calling the existing rollback entry. It returns 2 after successful rollback to
stop the deployment, not to continue publishing.

Before changing the active target, `nginx-atomic.sh switch-candidate` emits
`rollbackSnapshot=VERIFIED id=... sha256=...` for its validated pre-cutover backup.
Record these two values in the controlled round context as
`MARKETCLAW_ROLLBACK_SNAPSHOT_ID` and `MARKETCLAW_ROLLBACK_SNAPSHOT_SHA256`.
Keep `MARKETCLAW_NGINX_EVIDENCE_ROOT` and the original verified port/container/
image/storage/source context unchanged. Never derive the digest from a damaged
file or choose an unverified "latest" backup. Missing identity stops recovery.

For a rejected upstream, recovery verifies that exact snapshot independently of
the bad upstream content, retains the failed configuration in a separate evidence
directory, restores atomically, runs `nginx -t`, reloads, checks original health
and reruns the normal post-rollback gate. Only then is `recovery=COMPLETE` emitted.
Failures identify `stage=...`, return nonzero and preserve evidence. Dry-run checks
the same trusted source but makes no configuration change. This path does not
authorize restoration of changed vhost/include sources or arbitrary paths.
