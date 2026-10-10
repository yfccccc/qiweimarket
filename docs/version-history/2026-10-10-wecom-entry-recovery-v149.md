# WECOM_ENTRY_RECOVERY_V149

- Date: 2026-10-10
- Author: Codex, requested by the MarketClaw owner
- Status: LOCAL_REAL_BROWSER_AND_GITHUB_GATE_PASS_PENDING_EXACT_RELEASE_APPROVAL
- Production baseline: v1.4.8 / d53fe841d88c4ebb44a4ac1ddeb8e8c2f8728d31
- Repository baseline: 3c3d3cdd2604ce6c1bd0ba2d79c0f2aed8f2307e (v1.4.8 plus already completed maintenance/evidence; application sources unchanged)
- Candidate: v1.4.9
- Modules: four toolbar entry routes, workspace page authentication fallback, application-only redacted diagnostics

## Single objective and acceptance

From the real mobile customer-chat toolbar, smart reply must complete legitimate WeCom OAuth and open the correct feature without email/password input. Preserve all four independent targets, identity validation, tenant isolation, customer context and existing roles. No authorization/member/license repairs, database migration, shared configuration or unrelated feature work. Final owner phone click occurs only after the repair is deployed; technical tests are not phone acceptance.

## Evidence and root-cause boundary

- Owner reports repeat real-mobile failure on v1.4.8, including approximately 18:39 Asia/Shanghai. Scoped application logs show a direct-entry OAuth fallback/start at 18:37:52, but no callback through the subsequent 18:47 inspection. Other visible 18:29:32 events are labelled operator probes, not real employee success. Existing access logs cannot reconstruct the missed request. Do not claim an observed callback failure or cookie failure from this absence alone.
- Executable local reproduction: a valid signed authVersion=0 cookie passes the proxy, which does not query identity revocation. The page guard then correctly rejects an identity at authVersion=1 but incorrectly sends this WeCom entry to the password login page. All four paths reproduce this missing OAuth recovery. A second deterministic entry defect is reliance on the wxwork UA marker for unauthenticated direct URLs: clients without that marker go straight to password login.
- These are confirmed application defects repaired here. Which branch handled the owner's exact historical request remains unobserved; the new application events close that diagnostic gap without asking the owner to extract URLs or credentials.

## CHANGE_SCOPE

- `proxy.ts`: unauthenticated four-entry URLs start OAuth independently of UA; detected WeCom clients refresh an existing signed session before entering the page; the OAuth-return marker prevents repetition but never authenticates. Log only fixed event/target names and booleans for toolbar requests and login-page arrival.
- `lib/auth/workspace-page-identity.ts`: after the unchanged identity/role checks fail, only the four toolbar paths recover via existing OAuth; failed OAuth returns stop at explicit status. Other pages, platform routing and unexpected database errors retain their behavior. Log accepted role or denied branch, never identity values.
- `components/wecom-sales-page.tsx`, `app/wecom/status/page.tsx`: pass the loop-prevention flag and display an explicit denied-identity message. Customer queries and tenant filters are unchanged.
- Tests: `scripts/wecom-real-entry-routing.test.js`, `scripts/identity-entry.test.js`, `scripts/wecom-entry-recovery.test.js`, `scripts/wecom-entry-recovery.browser.js`.
- Existing release profile/workflow gain only this exact version and test invocation; previous profiles and rejection tests remain enforced. No new release infrastructure.
- Records: this version, existing index/master SOP and v1.4.8 actual-failure evidence.
- No incidental refactoring, dependencies, provider API/session format changes, credential changes, or additional roles.

## DATABASE_CHANGE

NONE. No schema, migration, production data write, binding mutation or extra administrator authority. The only database fixtures are synthetic members in a new loopback-only local acceptance database; they are removed by the test.

## Verification

- Targeted executable tests: 14/14 PASS, including stale authVersion, disabled/missing identities, disabled tenants, invalid role, forced password change, OAuth-return failure, unrelated-page routing and unexpected database error propagation.
- Existing third-party OAuth/state/member/cancellation/tenant-isolation acceptance: PASS. No production authorization/member recheck performed.
- TypeScript: PASS before browser startup and after task-generated reference cleanup.
- Local Edge browser on the actual Next application with required authentication and synthetic PostgreSQL: PASS for all four targets, each with missing/stale Cookie and present/missing wxwork UA; fresh synthetic session enters its own tenant; stale/invalid return stops at explicit status; sales admin API remains 403. Stops after observing the real official OAuth redirect response; it does not fabricate a provider callback or prove real phone OAuth.
- Browser harness correction: initial sandbox network restriction and an incorrect assumption that Playwright intercepts all HTTP redirect URLs prevented its boundary assertion. The final runner observes the application's real OAuth-start 302 then closes the context; no application workaround or assertion removal was used. Temporary Next/loopback database were stopped after passing, with only task-generated resources eligible for cleanup.
- Browser-accepted application commit: a1d4a16c716b66103abf653f1379e34722af1b5d. Subsequent exact release-profile metadata does not alter runtime code.
- Production mobile result: NOT_YET_RETESTED_AFTER_PATCH. No new release is claimed by this preparation record.

## GitHub result and current release boundary

- Fixed release candidate: `e4c576ff2441af3ec661ef214d2cb3c7d88eaeca`; branch `codex/wecom-entry-recovery-v149`; Draft PR https://github.com/yinuocheng123-cloud/qiweimarket/pull/74.
- Complete existing Release Gate https://github.com/yinuocheng123-cloud/qiweimarket/actions/runs/38046665569: SUCCESS on that exact commit, including exact scope, tenant/authentication/WeCom checks, dependency security audit, application build and container integration. No failed assertion, gate or test was disabled.
- Only the task-generated `.tmp-v149-entry-pg` and `.tmp-v149-next` directories were removed after their processes stopped and exact paths were validated. Synthetic fixture rows had already been removed by the runner. Existing dirty knowledge scripts, maintenance files and generated Next file remain excluded from commits.
- Exact v1.4.9 approval was requested once with candidate commit and zero database/shared-configuration scope. No approval response has yet been received. The old v1.4.8 approval is not reused for v1.4.9. No official tag/image publication, production configuration, application restart or database operation has occurred for this patch.
- `DEPLOY_STATUS=NOT_DEPLOYED_APPROVAL_PENDING`; `VERSION=v1.4.8_CURRENT_PRODUCTION`; `COMMIT=d53fe841d88c4ebb44a4ac1ddeb8e8c2f8728d31`; `HEALTH_STATUS=HEALTHY_AT_SCOPED_READ_ONLY_OBSERVATION`; `ROLLBACK_READY=V148_RETAINED_FOR_CANDIDATE`; `SCOPE_AUDIT=PASS_16_EXACT_PATHS_FOUR_RUNTIME_FILES_NO_DATA_OR_SHARED_CHANGES`; `REGRESSION_STATUS=PASS_LOCAL_REAL_BROWSER_AND_FULL_GITHUB_GATE`; `BLOCKER=EXACT_V149_RELEASE_APPROVAL_MISSING`. Real mobile success remains unverified until deployment and the single owner click.

## Deployment and rollback conditions

### Exact owner approval and predeployment backup

- Owner explicitly approved `APPROVED_VERSION=v1.4.9` and `APPROVED_COMMIT=e4c576ff2441af3ec661ef214d2cb3c7d88eaeca`, including the existing backup/deployment/health procedure. The approval is accepted; it will not be requested again for this target.
- The immutable v1.4.9 tag points to that exact gated commit, not the later documentation-only branch head. Official image workflow run `38047318191` is in progress. Operational probes and records added after approval are not substituted into the approved application artifact.
- Fresh full backup `/opt/marketclaw/backups/v149-entry-recovery-e4c576f/`: database SHA-256 `5377aa71de1da4b2becc582dfedb1a232d422685ab041d0adb7ec6dea71c0afa`; storage SHA-256 `7d8712c6a14700ef31328f8452c0e399144f809e3314dab07dc5d1bdc6cc7d6f`; deployment SHA-256 `a94425b09c01eea22a17f0a719424a3a769b5042c3df3f4109f21b36920baf5d`.
- Complete database restoration passed in a networkless, 0.5 CPU/512 MiB temporary PostgreSQL with exit-on-error; restored formal knowledge count is 29. Only that temporary container was removed. Existing databases, volumes and backups were untouched.
- Fresh running rollback observation: v1.4.8 image `sha256:854df49650453c88273e4cd40ee9816ec9cf8b84599796d13a6cb09d78fb4d06`, healthy, restart count 0; retained `.active.env` exists. Public upstream remains the existing loopback 3254; no edge switch or shared configuration change is planned.

Use the established local → GitHub PR/Release Gate → immutable image → existing MarketClaw app/internal proxy deployment. No shared edge edits, service restarts, binding repairs or data restores. v1.4.8 image and active environment remain the direct application rollback; existing verified backups remain untouched. Exact release approval is required before official tagging or production deployment.

## Related Versions and history actually read

- `WECOM_TOOLBAR_OAUTH_V148`: current four signed OAuth destinations, exact binding repair already complete, failed phone acceptance. Preserve all four targets and do not repeat data maintenance.
- `WECOM_TOOLBAR_LINKS_V147`: existing four configuration cards and copy controls. No UI redesign or new business pages.
- `ACCOUNT_PASSWORD_MANAGEMENT_V1`: current authVersion invalidation and enabled/forced-change checks. Recover through OAuth without accepting revoked sessions or weakening those checks.
- `WECOM_SMART_REPLY_OAUTH_V1`: original UA-only fallback and explicit missing-cookie handling. Remove the dependency on UA when no session exists and keep status failure instead of loops.

These are the three most recent original records and the directly related original OAuth record read for this patch. Previously read identity-entry/session implementation supplies the exact unchanged permission boundary.
