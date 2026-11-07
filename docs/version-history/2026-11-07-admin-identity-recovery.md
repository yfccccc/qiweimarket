# WECOM_ADMIN_IDENTITY_INSTALLED_RECOVERY

Date: 2026-11-07. Author: Codex. Status: local candidate; production approval and real administrator/phone acceptance pending.

## Objective and baseline

Keep the existing installed application and employee configuration. Verify the current operator through third-party OAuth, then require a separate explicit confirmation before reconciling an installed grant. Do not repeat the already-installed website authorization flow, exchange old AuthCodes, create formal_pending, or convert ordinary binding intents.

Development baseline: main 8d535fb615d99c6ffdfc0b6ae6ed65c0e0a21791. Earlier local handoff work and evidence are preserved on codex/installed-authorization-handoff at edd112d; they are not silently promoted into this runtime. Its Master and original version evidence are retained for continuity. PR93 and PR97 are unchanged.

Read-only production inspection this round: app, Caddy and PostgreSQL healthy; image ghcr.io/yinuocheng123-cloud/marketclaw@sha256:256830874d0ed4e4cc229b420b5f2e6ee209ac888bcecefd8c4cb59d17093c97; version v1.4.29, commit f641be5ab6a0de74b2572ce7b72044d5426457a5, BUILD_ID f641be5ab6a0. No production writes or new provider calls were performed.

## Change scope

- Dedicated /admin/wecom-identity page and /api/wecom/admin-identity start, callback, confirm handlers. Platform impersonation session selects the tenant; no client-supplied tenant or agent selects the target.
- Read-only OAuth uses fixed server callback origin, SuiteID, snsapi_base, signed 96-character alphanumeric state, host-only HttpOnly cookie and exact session binding. Five-minute, bounded in-process one-use state/code-hash registry. Process restart or cross-process routing fails closed. No account, employee binding or authorization intent is created by verification.
- Official getuserinfo3rd identity must contain matching CorpID and unambiguous UserID. No OpenId/name/open_userid fallback. Live get_auth_info and get_admin_list must establish an unambiguous installed administrator-authorized agent and exact auth_type=1 UserID. This proves application administration, not corporate super-administration. Existing suite credential cache is reused; a cache miss in this path requires a fresh persisted suite ticket before a single bounded token request. No retry or credential output.
- Explicit same-origin POST and checkbox consent are separate from OAuth. Immediately recheck current grant and application-admin permission, then use the existing Suite+Corp advisory lock. Require unchanged cancelled target, latest unclaimed exchanged credential, correct tenant and active platform impersonation. Reject later cancellation, same-second cancellation, credential changes and competing recovery. Expired temporary AuthCode dates do not invalidate an already-exchanged permanent credential; the credential is revalidated through Tencent and never redeemed again.
- Snapshot the entire historical cancelled canonical row and official/admin evidence using existing AES-GCM in AccountAuditEvent before atomically updating the canonical authorization. The composite Suite+Corp primary key remains unchanged. Existing attempts, test guards, intents, employee bindings and business data are not edited. No fake create_auth notification or lastAuthCodeHash is manufactured.
- Cancellation handling recognizes only a matching committed recovery audit when deciding whether a late, older cancellation predates recovery. Same-second/newer cancellation still wins. A delayed historical create_auth is still superseded, but an exact committed recovery audit prevents deletion of its retained exchanged evidence. Other AuthCode-based authorization behavior is unchanged.
- Page reads current authorization again after a completed recovery; a later cancellation cannot be shown as current success. Error output is limited to fixed result codes, with no raw provider text, request URLs, credentials or identity payloads.

DATABASE_CHANGE: no schema or migration. The prospective production confirmation transaction changes only the selected canonical authorization and inserts one encrypted audit. Nothing has been executed on production. No deployment assets, dependencies, normal employee OAuth callback or permission rules changed. No incidental refactoring.

## Verification and limits

- TypeScript no-emit: PASS.
- 82 relevant automated checks (54 identity/authorization, 22 notification and 6 session): PASS, including twelve new identity/state/provider checks and original affected authorization/employee-entry protections.
- Real isolated PostgreSQL with all 31 repository migrations: 13/13 PASS. Read-only verification, explicit confirmation, 12 historical attempts/guards/bindings retained, exact encrypted cancelled snapshot, expired proof, wrong tenant, changed credentials, concurrent cancellation, same-second cancellation, stale cancellation, duplicate recovery, transaction rollback, delayed historical notification evidence retention and other enterprise isolation. Tencent was simulated; no production data used.
- Local actual Next routes and headless Edge, 390px viewport: 8/8 PASS_TEST. Signed platform session, real start POST and redirect configuration, local OAuth callback with synthetic provider, read-only database assertions, unchecked consent, cross-origin rejection, explicit recovery/audit, replay and anonymous rejection. Source hashes/results: docs/acceptance/2026-11-07-admin-identity-recovery.json; screenshot: docs/acceptance/2026-11-07-admin-identity-mobile.png. Not real Tencent/phone acceptance.
- Initial local browser runner failed due Windows preload-path escaping; fixed in test runner. External browser navigation simulation did not reach the expected page twice; stopped that approach, verified the real local start response without external navigation, and explicitly simulated only Tencent before exercising the real callback. No product security check was disabled.
- Initial cloud CI passed 9/9 on b2aae70; Release Gate correctly rejected a synthetic administrator password placeholder under the migration constraint. Both test fixtures now use the existing password hash function; no constraint was weakened. Migrated local database and browser checks pass. The late-notification retention reproducer first failed and now passes after the limited audited-recovery guard. Final candidate cloud CI/Release Gate pending. No official tag/image/release/deployment created. Real owner acceptance remains BLOCKED_OWNER_ACCEPTANCE_MISSING.

## Production conditions and rollback

New exact commit/version approval is required before official merge/tag/deployment; past capacity exceptions do not apply. Verify callback trusted-domain coverage, callback-query log redaction, actual backup/restore/space and rollback assets before deployment. Runtime state is ephemeral and single-process: a restart requires a new read-only OAuth verification, never implicit restoration. This is a deliberate current limitation, not a distributed session system.

After approved deployment, the administrator must use the existing platform target session inside the same enterprise-WeChat browser, verify identity, then explicitly consent on the page showing company, AgentID and Tenant. Do not present this development path as a working production link before deployment. Validate authorization and audit, then real employee phone login and the four existing toolbar pages. Application rollback must retain the recovery audit and all new business data; never restore an old database snapshot over new records.

## Related Versions / context read

- 2026-11-07-installed-authorization-handoff: prior complete agent parsing, code/expiry tests and actual already-installed preview. Its 79+14 results do not establish this new recovery path; no repeated preview or AuthCode use.
- 2026-11-06-v1429-deployment-binding: immutable production identity and one-use deployment approval; not reusable approval for this candidate.
- 2026-11-05-wecom-callback-observation: production diagnostic boundary, no inferred real callback/phone success.
- 2026-11-01-wecom-formal-transition-database: same corporate lock, durable cancellation ordering, same-second cancellation, rollback and other-tenant preservation must remain effective.
- 2026-11-01-pr92-ci-scope: pin the exact changed runtime and file scope; keep dependency/security gates and historical profiles.

Official references: https://developer.work.weixin.qq.com/document/path/91121 (third-party identity); /90597 (website authorization); /100964 (events); /90600 (suite ticket); /100073 (application administrators). The existing suite-scoped get_admin_list compatibility endpoint was verified in this project's prior official read. It is documented as legacy; an API error must stop verification, not prompt privilege widening or a silent endpoint fallback.

## Approved release and isolated server preview — 2026-11-07

Owner accepted PR98 and explicitly approved v1.4.30 merge/tag/build, excluding production switch. Accepted c3ad1b5f73878eaa89f2bb72c5a127ebb262ad85 and merged c7b0ba4538904d3e6e090b0b36ee9e287b74d82a have identical trees. Release run 42367879844 build and independent immutable pull/startup jobs succeeded. BUILD_ID c7b0ba453890; registry index sha256:230cf82e6182e3377bfc3d73487305c813e64510e9fd91c44ba6611b3239ff7b.

Latest owner instruction permits an independent server source copy/build/preview, superseding this task's earlier no-server-build restriction without authorizing production cutover. Since the identical official artifact had just finished and the server had no build cache, it was reused rather than rebuilt. Exact source c3ad1b5 was archived into the isolated directory. The existing formal offline archive contract verified the official TAR hash, platform manifest/config, version, SHA and BUILD_ID before starting anything.

Three isolated, resource-limited preview services healthy; network internal, synthetic database in tmpfs, no production credentials/volumes/database connection. Applied31 migrations only to that empty database. Five real Edge preview checks passed; no Tencent or real phone acceptance. Operator harness connection/wait/cookie/status-contract corrections are preserved in the linked record; no runtime or product safety-test changes. Original11 running containers unchanged. v1.4.29 rollback tag and9 private config snapshots verified. Production remains v1.4.29; static capacity exception and exact cutover approval are still pending. See [single preview/cutover record](../acceptance/2026-11-07-v1430-preview-and-switch-confirmation.md) and unique Master for current evidence and next action.

### Minimal deployment-tool compatibility follow-up

The existing one-use supervisor was fixed to v1.4.29 and registry-only arguments, while the already verified image was delivered through the existing official offline-archive path. Bind the target/receipt to exact v1.4.30 and admit only its paired root-private image.tar/image.tar.sha256 paths. Keep the runner's archive/platform verification, one-use receipt, expiry, process ownership, default capacity gate, rollback and data checks unchanged. No application/schema/dependency changes, no new image. A specific thirteen-file CI profile freezes the complete application at c7b0ba4 and includes existing evidence plus the limited tool/test/selector delta.

Fourteen affected capacity/release-path tests pass, including explicit rejection of consumed old identities, mixed/traversal paths, expired/unapproved windows and insufficient capacity. The unchanged budget formula includes both components and extra compressed/unpacked staging: the documented request is corrected from7.5GiB to10GiB including4GiB reserve. No approval/receipt was minted. First dependency check selected its default profile because an unsupported environment selector was used; rerun uses the existing documented --scope-version argument. Cloud checks and owner production approval remain pending; no production action is authorized by this source change alone.

Draft PR99 records this limited follow-up. First cloud CI run42370970686 passed8/9; its shared-host job and Gate42370970554 both rejected the same stale workflow test expecting the literal v1.4.29. The current-workflow assertion now requires exact v1.4.30-deployment-test and rejects the old admin-recovery selector; immutable-head, checkout, scope and credential checks remain. This is not a runtime change or a weakened security expectation. Final cloud results remain pending.

Final follow-up evidence at20:16CST: commit284f7ac34d0da24249479cfc989c11f1432ad95d passed CI42371181056 all9jobs and Release Gate42371181033 (no skipped steps). Complete scope regressions36/36 passed. Draft PR99 remains unmerged. A final bounded read-only production/preview inspection found all6services healthy/restart0 and13,036,773,376bytes free; no production switch or recovery performed. Owner approval is still pending for the precise v1.4.30 cutover; original production remainsv1.4.29. This post-validation documentation does not change the checked code or official image.
