# WECOM_CALLBACK_ACK_RECOVERY

## Metadata

- Version ID: `WECOM_CALLBACK_ACK_RECOVERY`
- Date / author: 2026-10-28 / Codex, scoped local repair and review.
- Status: `LOCAL_TESTED_RELEASE_PENDING`.
- Repository baseline: `yinuocheng123-cloud/qiweimarket`, `main` at `35a7ab2882f7e35c57474b47bde467e2c6563c3f`.
- Frozen implementation commit: `043f650286a67de81ae791827b0ebe0f3ea4aa18` (callback repair plus required Next security update); Draft PR: [#91](https://github.com/yinuocheng123-cloud/qiweimarket/pull/91). The independent CI test identity is `v1.4.23-wecom-callback-test`; no official release tag or published image is created.
- Modules: encrypted WeCom instruction routes, authorization notification persistence/recovery, callback verification diagnostics, isolated acceptance.
- Requested work: take over troubleshooting and prepare a verified repair. This candidate includes implementation, tests and a reviewable Draft PR. No production deployment, migration, credential/configuration change or WeCom console change has been performed; the existing release gates still apply.

## UNIQUE_GOAL

Remove external authorization exchange/provisioning from the response path of a verified `create_auth` notification while preserving durable receipt, one-time AuthCode safety, tenant binding and cancellation ordering. Add safe evidence for the separately reported GET callback-verification failure. Complete the candidate through the existing review process without widening it into independent login-suite support or a general job platform.

## Baseline and evidence boundary

The repository's `command` and `events` POST routes awaited `handleWecomInstruction`; `create_auth` awaited external permanent-code exchange and tenant provisioning before returning `success`. The existing `WecomAuthorizationAttempt` journal already protected one-time exchange and persisted its result, but a prompt callback ACK and autonomous recovery of accepted notifications were not a complete path. This is the confirmed source-level dependency repaired here. It does not prove which phase caused the user's particular production installation failure.

The separate service-provider **登录授权 → 申请校验** page still reports that the service provider did not respond after the user reused the main application's callback fields. Its true platform request/error category has not been obtained. This round's public observations included an upstream timeout on one probe, then a parameter-free GET returning `400 MISSING_PARAMETERS`, and a deliberately invalid synthetic signature returning `403 INVALID_SIGNATURE`. These observations show those particular requests reaching or failing to reach a route; they do not validate the user's Token, AES key, receiver, or real platform challenge. The synthetic 403 is an intentional negative test, not a captured user failure. Protected build-info did not establish the deployed commit. `PRODUCTION_COMMIT=UNKNOWN_THIS_SESSION`; historical v1.4.23 evidence is not a fresh runtime identity check.

The existing adapter still selects one receiver from `WECOM_SUITE_ID || WECOM_CORP_ID || WECOM_RECEIVE_ID`, with strict signature, AES and receiver checks. Authorization business logic still uses the configured main suite. No independently configured login SuiteID/secret, receiver bypass or multi-suite fallback was added. The initial receiver rule for a separate login authorization application is not guessed from the form or its reused keys.

## CHANGE_SCOPE

- `app/api/wecom/command/route.ts` and `app/api/wecom/events/route.ts`: verified `create_auth` first commits its durable receipt and existing encrypted attempt, then returns the protocol `success` response. External exchange/provisioning is scheduled with `after`. A persistence failure returns 503 and schedules no work; an `after` registration failure is logged without discarding a committed receipt. Other instruction and data-notification handling retains its existing entry boundary.
- `lib/wecom/authorization-service.ts`: adds durable acceptance and resumption around the existing attempt journal. Duplicate delivery preserves the first receipt/event time and code expiry. Conditional exchange ownership, encrypted permanent-code staging and transactional tenant provisioning remain authoritative. An expired/unknown in-flight exchange requires a new authorization instead of reusing the old code. Provider work is bounded, and browser-bound authorization remains subject to its signed state and server-held tenant intent.
- The same service persists cancellation evidence even before a first authorization row exists, serializes the relevant corporation transitions, and rejects delayed older creation/cancellation from overriding a newer canonical authorization. Recovery rechecks the canonical authorization when an attempt is complete but its notification receipt is unfinished. This preserves cancellation and existing-tenant semantics after moving installation work out of the response path.
- `lib/wecom/authorization-notifications.ts`: a bounded scanner for current-suite pending `create_auth` receipts, with one active pass per process. The database attempt/transaction rules provide cross-process correctness. Recovery uses the existing Next server and PostgreSQL without a separately operated service.
- `instrumentation.ts` and `scripts/start.js`: the supported `npm run start` entrypoint sets a worker flag only in the server child. Node runtime registration with that flag and a configured suite starts one recovery pass and an unref'ed 10-second interval. Missing flag, Edge runtime or missing suite returns before importing worker dependencies. Scanner errors are contained and logged; restart recovery does not depend on another provider callback.
- `lib/wecom/callback-observability.ts` and command GET: a fixed-field failure event with generated correlation ID, fixed route/method, allowlisted status/HTTP code and elapsed time. Error responses carry the correlation ID and `no-store`. No callback URL/query, Token, AES key, nonce, ciphertext, decrypted message or receiver is included in the diagnostic record. Successful verification still returns the exact decrypted echo.
- Additive schema/migration, focused test scripts, existing acceptance-double updates, npm test entries, this record and one index entry. The actual CI audit also required Next 16.4.3 and its matching lock entries. A separate exact CI test-candidate profile covers this patch without rewriting any prior fixed release. Deployment configuration, UI, AI/retrieval, customer/handover features and account/permission models are unchanged.

## DATABASE_CHANGE

`ADD ONLY`: `WecomAuthorizationNotification`, migration `20261028000100_wecom_authorization_notification`, a primary event key, nullable unique AuthCode hash and bounded scan/order lookup indexes. The receipt stores event type/time, current-suite metadata, optional verified corporation identity and processing status. Secrets remain encrypted in the existing attempt journal; no plaintext AuthCode or permanent code is added to the receipt.

Receipt and initial attempt commit in the same transaction before ACK. A cancellation receipt can exist before an authorization row, so it is not dependent on an existing authorization foreign key. Existing business tables are not migrated, deleted, bulk repaired or reseeded. Normal authorized processing can still create/update the existing authorization, enterprise and member records according to the prior contracts.

Production migration is `NOT_RUN`. Prisma validation passed, and all 31 historical/new migration SQL files applied to a temporary PostgreSQL 16.10 UTF-8 empty database. The new notification/database suite also passed its seven scenarios and cleaned up its own fixtures. This is isolated database evidence, not a production migration or backup-restore claim.

## Local verification at record creation

| Check | Result | What it establishes / limit |
| --- | --- | --- |
| `scripts/wecom-authorization-notification.test.js` | **22/22 PASS** | Real TypeScript services and both routes with isolated transaction/provider doubles: durable ACK while exchange is blocked, failed persistence rollback, failed post-response scheduling recovery, signature denial, duplicate time/expiry, pending/exchanged recovery, one exchange owner, browser-intent race, cancellation/newer-authorization ordering and unfinished receipt recovery. |
| `scripts/wecom-authorization-runtime.test.js` | **4/4 PASS** | Real `register`, `start.js` and sanitizing logger in VM-isolated globals: startup gating, child-only flag, single startup pass/timer, async failure redaction and interval retry; fake timer, no real DB/network. |
| `scripts/wecom-callback-protocol-acceptance.js` | **PASS** | Real adapter/route protocol with business boundaries mocked; signature/AES/receiver denial, exact success echo, safe diagnostics, correlation response, and isolation from an ambient `WECOM_SUITE_ID`. |
| `scripts/wecom-third-party-acceptance.js` | **Local isolated and real PostgreSQL checks PASS** | Existing authorization/state/tenant/credential behavior retained. The later isolated DB run also passed `CROSS_PROCESS_DATABASE_CLAIM`, `CRASH_RESTART_REAUTHORIZATION` and `MIGRATION_ROLLBACK_COMPATIBILITY`; it supersedes the initial no-DB run's `NOT_RUN_NO_DATABASE_URL` markers for these checks. |
| `scripts/wecom-test-reauthorization.test.js` | **20/20 PASS** | Existing explicit test-authorization, signed state, target and replay boundaries retained. |
| `scripts/wecom-existing-tenant-binding.test.js` | **2/2 PASS** | Existing server-selected tenant binding and conflict contract retained; no changes required to this file. |
| Prisma validation / isolated migration chain | **PASS** | All 31 historical/new migration SQL files applied to a temporary PostgreSQL 16.10 UTF-8 empty database. No production DB or credential used. |
| `scripts/wecom-authorization-notification-database.js` | **7/7 PASS on PostgreSQL 16.10** | Durable staging/concurrent deduplication, independence from a slow provider, database exchange ownership, exchanged-result recovery without re-exchange, first-provision cancellation tombstone, later-create/stale-cancel ordering, and own-fixture cleanup. |
| `scripts/wecom-unified-identity-database.js` | **11 scenarios PASS on PostgreSQL 16.10** | First entry, concurrent member provisioning, tenant/identity denial, tenant-scoped cancellation, ordinary website access, reauthorization, cancellation during session issuance, and metadata-only logging remain valid. Synthetic cancellation fixtures now include distinct official event timestamps while duplicates retain their original timestamp. |
| Changed routes/instrumentation and real transitive dependencies: scoped TypeScript | **PASS** | Actual imported dependency closure typechecked; this does not establish the full repository build. |
| Existing scope guard on downloaded working tree | **PASS** | Local source-scope check only; not the exact GitHub candidate/release scope gate. |
| Full repository typecheck / application build | **Tracked by PR #91 checks** | The partial local source snapshot lacks unrelated modules/dependencies; its full-repository tsc cannot establish a full PASS. The PR's exact-head checks carry the complete-source results. |
| Exact candidate GitHub CI / Release Gate / Draft PR | **Draft PR #91 created; dedicated test profile** | Inspect that PR's checks for the current head. `v1.4.23-wecom-callback-test` pins baseline, frozen runtime and the exact 25-file set; prior fixed profiles remain intact. The startup instrumentation and start script are included in immutable runtime inputs. No earlier candidate's gate result is substituted. |
| Real platform GET verification and formal installation | **UNVERIFIED** | No real challenge/error classification, production ACK timing or successful customer installation is claimed. |

The notification tests check that a response settles independently of a blocked provider, not that production latency is below a particular threshold. Two isolated database runs measured a local durable staging operation at **15 ms** and **17 ms**; `productionCallbackTimingVerified=false`. These are not Tencent/public-network response-time measurements or SLA proof.

The dedicated DB suite reported `DURABLE_STAGE_AND_CONCURRENT_DEDUPLICATION`, `STAGE_INDEPENDENT_OF_SLOW_PROVIDER`, `DATABASE_EXCHANGE_CLAIM`, `EXCHANGED_RECOVERY_WITHOUT_REEXCHANGE`, `CANCEL_TOMBSTONE_BLOCKS_FIRST_PROVISION`, `LATER_CREATE_AND_STALE_CANCEL_ORDERING` and `OWN_FIXTURE_CLEANUP` as PASS. The older attempt-journal suite supplies the independent-process/crash evidence separately; the new suite's checks are not relabelled as a real operating-system crash test.

Initial framework review used the installed Next **16.3.8** source and bundled documentation: normal Node servers provide `waitUntil`, `after(callback)` waits for response close, root instrumentation is detected by default, and production-build registration is skipped. The actual required CI audit subsequently identified critical advisories in that baseline, so the candidate pins **16.4.3** and reruns its focused checks. Source review and runtime isolation tests do not replace the exact-candidate build.

## Required security and candidate-gate correction

The first exact PR CI run rejected the original Next dependency for [GHSA-2464-fhr4-w9xw](https://github.com/advisories/GHSA-2464-fhr4-w9xw), [GHSA-p3m5-59mp-jv5r](https://github.com/advisories/GHSA-p3m5-59mp-jv5r) and [GHSA-673q-mjm6-r5xr](https://github.com/advisories/GHSA-673q-mjm6-r5xr). Next is now exactly 16.4.3. Only the root Next declaration and matching `next` / `@next` lock entries change; all unrelated lock records remain equal to the baseline. `npm audit --package-lock-only --omit=dev --audit-level=high` then reported zero vulnerabilities. The audit threshold is unchanged.

The original v1.4.23 gate is correctly bound to another runtime and cannot admit this patch. The existing named-test-candidate pattern is used to add a new exact profile with baseline `35a7ab2882f7e35c57474b47bde467e2c6563c3f` and frozen implementation `043f650286a67de81ae791827b0ebe0f3ea4aa18`. The two CI workflows select that test identity; the release-image workflow and official tags are unchanged. Positive and negative scope/dependency checks retain exact package/lock, registry/integrity, native dependency and runtime immutability requirements. Passing this test profile does not authorize deploying over an unverified production baseline or discard work from other open release candidates.

Test adaptations keep the real protocol and authorization assertions. The old suites gain only the new notification persistence double/transaction behavior and valid event-time inputs required by the production protocol; failed acceptance is still injected at the durable write boundary. No gate, signature check, receiver check, tenant constraint or prior failing business assertion is removed to obtain PASS.

## Success/failure analysis and remaining risks

The repaired response path no longer waits for the external authorization exchange. A `success` ACK now means the verified notification and recoverable attempt are committed; it does not mean a tenant is already active. Existing website installation still reports authorization completion only after its authorized transaction completes. OAuth continues to require a current active canonical authorization and valid member/identity state.

The local regressions reproduced delayed-event races that become material once provisioning is asynchronous. A first late delivery of an older `create_auth` or `cancel_auth` must not replace or revoke a newer browser authorization; an unfinished receipt must not misreport an already cancelled/replaced canonical authorization as current. The final notification suite covers these conditions along with the original duplicate/cancellation cases.

An external provider and a local database cannot commit atomically. A crash after Tencent consumes a one-time code but before the response is durably staged remains an unknown outcome and requires a genuinely new authorization. Restoring local database state does not undo Tencent-side authorization. A database outage can still prevent timely durable ACK; this patch removes external provisioning from that budget but does not claim a measured production one-second guarantee.

Startup recovery is supported by the existing Docker `CMD ["npm", "run", "start"]` chain. Direct `next start` does not set the runtime-only worker flag and is not a substitute for this recovery entrypoint. A server with no configured main suite does not start the scanner. The deployment must include the additive migration and a Prisma Client generated from the new schema before this code runs.

GET verification remains a separate unresolved observation. After an authorized deployment, its fixed error class and correlation ID can identify the next real platform failure without copying credentials or disabling validation. `INVALID_RECEIVER` is one possible category, not the confirmed root cause of the user's login-authorization form failure.

## Release boundary, gates and rollback

Current delivery is a scoped tested candidate and Draft PR. `PRODUCTION_ACCESS=NOT_CONNECTED_THIS_SESSION`; `SERVER_CHANGED=false`; `WECOM_BACKEND_CHANGED=false`; `PRODUCTION_MIGRATION=NOT_RUN`. No new release number/tag, official image, production restart or console configuration has been created. The production environment has not been available for authenticated inspection or deployment during this session.

Keep the existing exact-candidate CI/Release Gate, immutable artifact identity, verified backup/restoration and rollback process. The latest release record explicitly corrects a historical capacity-gate omission; its old successful functional release is not a capacity waiver. Before a later authorized deployment, re-establish current runtime/rollback identity and satisfy the actual capacity gate. This task neither lowers thresholds nor changes deployment entrypoints to bypass a gate.

Before release, rollback is reverting this candidate. After an eventual additive migration, application rollback restores the freshly verified prior image/configuration and retains both the new notification receipts and existing attempt journal. Do not drop recovery tables, erase pending work, delete enterprise/member/customer data, or replay an old one-time AuthCode as a rollback procedure. The old image does not scan the new receipt table: already ACKed pending work can remain paused after application rollback. Inspect and preserve its state; resume through a reviewed recovery-capable candidate or require new authorization for unknown exchange outcomes. Database restoration is a separately verified recovery action, not a reversal of Tencent's external state.

Stop promotion or roll back the application on wrong-tenant binding, duplicate enterprise provisioning, credential leakage, revoked authorization becoming active, broken signed-state rules, persistence-without-ACK-contract failure or failed existing required checks. Real provider validation remains a separate acceptance step after an authorized release.

## Related Versions and original records actually read

Repository `AGENTS.md` and `docs/MARKETCLAW-CLEAN-REBUILD-CHARTER.md` were read. The following original records were opened for this task; index text, PR descriptions and the original records' own historical lists are not treated as additional files read. Remote historical files were read at the repository baseline above.

| Original record | Relationship and concrete decision retained |
| --- | --- |
| [2026-10-22-customer-handover-v1423-release.md](2026-10-22-customer-handover-v1423-release.md) | Recent release/recovery context. Preserve the delivered customer behavior and immutable artifact/backup process. Its later capacity correction overrides the earlier implication of full deployment compliance; historical image/commit and storage observations do not establish current production facts or authorize this release. |
| [2026-10-22-customer-handover-local.md](2026-10-22-customer-handover-local.md) | Recent product and local-evidence boundary. Preserve customer ownership/history/handover behavior. Exact locked dependencies and generated Prisma types are prerequisites for a full build; a local preview or partial installation is not a release artifact. |
| [2026-10-22-wecom-unified-identity-v1422.md](2026-10-22-wecom-unified-identity-v1422.md) | Recent authorization/member identity and revocation context. Reuse identity creation and exact tenant/member rules, preserve ordinary website access and cross-enterprise identities, and do not claim real employee entry from isolated callback checks. |
| [2026-09-20-wecom-install-recovery-v1.md](2026-09-20-wecom-install-recovery-v1.md) | Same one-time AuthCode failure/recovery mechanism. Reuse database exchange ownership, encrypted staged results and transaction retry; never reclaim an expired exchange as proof that Tencent did not consume the code. Provider notifications and signed browser installation remain distinct paths. |
| [2026-09-14-wecom-third-party-first-auth-v1.md](2026-09-14-wecom-third-party-first-auth-v1.md) | Original suite/corporation/tenant and credential contracts. Keep strict authenticated callbacks, official CorpID-derived authorization, compound tenant boundaries, active-only OAuth and data-preserving cancellation; do not create a general service-provider platform. |
| [2026-10-09-wecom-existing-tenant-binding-v1.md](2026-10-09-wecom-existing-tenant-binding-v1.md) | Server-persisted tenant intent and same-corporation concurrency. Keep signed state/cookie validation, one-time intent claim and advisory locking; a notification worker cannot invent or transfer a browser's target tenant. Retain no-duplicate-Enterprise and cross-tenant conflict denial. |
| [2026-10-14-test-reauthorization-candidate.md](2026-10-14-test-reauthorization-candidate.md) | Explicit test authorization and exact existing installation target. Preserve purpose/suite/corporation/tenant checks and strict browser replay behavior; do not treat browser replay rules as a reason to reject legitimate webhook retries. Provider state is not rolled back by local restoration. |
| [2026-10-10-wecom-entry-recovery-v149.md](2026-10-10-wecom-entry-recovery-v149.md) | Existing four OAuth destinations and evidence limits. Preserve legitimate OAuth recovery, loop guards and business identity checks; earlier genuine mobile feedback does not establish this round's GET challenge or customer installation result. |

## Evidence and remaining release work

- Frozen implementation commit: `043f650286a67de81ae791827b0ebe0f3ea4aa18`; Draft PR [#91](https://github.com/yinuocheng123-cloud/qiweimarket/pull/91). GitHub checks are associated with the latest PR head and dedicated test profile.
- Isolated PostgreSQL migration, original attempt-process suite, dedicated new notification DB suite and corrected unified-identity DB regression: `PASS`.
- Scoped TypeScript / Prisma validation / local scope guard: `PASS`; full application typecheck/build and exact GitHub gate results are reported in PR #91 checks. The prior v1.4.23 fixed candidate remains intact; this branch uses its own fixed test identity.
- Production identity / real platform verification / formal install: `UNVERIFIED`; do not change from local or synthetic results alone.

`UNIQUE_GOAL=verified_callback_durable_ack_and_authorization_recovery`; `DEVIATION_VALUE=0`; `DEVIATION_STATUS=NONE`; `GOAL_PROGRESS=local_candidate_and_finite_regression_pass`; `PROGRESS_DELTA=durable_notification_ack_startup_recovery_and_safe_GET_diagnostics`; `BLOCKER=new_release_identity_connected_production_and_provider_acceptance_pending`; `NEXT_SINGLE_ACTION=inspect_PR91_checks_and_prepare_the_next_fixed_candidate`; `INDEX_UPDATED=true`.
