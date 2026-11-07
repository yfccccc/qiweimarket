# WECOM_ADMIN_PHONE_HANDOFF

2026-11-07 / Codex / LOCAL_ACCEPTANCE_PASS_CLOUD_PENDING. Same market19 execution chain; no new timed goal.

Final update: PR100 head a90bc87a4b2302ba7bf365c8a76fed2409fd2b95 passed full CI42377771159 (9/9) and Release Gate42377771606. Runtime038f419cdff4e78cc17a6a252f51acc9fd35e1da frozen. Task PostgreSQL/Next/Edge stopped;142228851bytes of task-generated data/cache removed after evidence preservation. This post-check record does not change the verified candidate or authorize a new production release. New version approval and real phone OAuth remain pending; production remainsv1.4.30. Original timed goal stays stopped.

## Root cause and baseline

Owner's real WeCom phone opening of v1.4.30 `/admin/wecom-identity` reached email/password login. Bounded public HTTPS reproduced HTTP307 to `/login?redirect=%2Fadmin%2Fwecom-identity`. Proxy requires a MarketClaw cookie; page/start/callback additionally require platform impersonation. Earlier browser acceptance supplied that cookie in the same browser, missing the separate phone browser case. This is not evidence of a Tencent identity or authorization failure.

Baseline dd136406f867ab5a66d59cffc6a658a63d093652 retains the deployed v1.4.30 code and deployment/handoff records. Production application remains c7b0ba4538904d3e6e090b0b36ee9e287b74d82a. Concurrent AGENTS.md changes and prior untracked files are excluded.

## CHANGE_SCOPE / DATABASE_CHANGE

- Authenticated start/page issues a signed five-minute one-use phone challenge, capped by the original session expiry. Target comes from the authenticated impersonation and existing credential checks. Link fragment is removed before OAuth and never sent in HTTP URLs. No platform cookie is transferred.
- Exact public phone page/start/callback use a separate random HttpOnly/SameSite=Lax cookie, signed state and atomic in-process invitation/code claims. Reuse SuiteID/snsapi_base, fixed server callback and exact CorpID/UserID/application-admin proof. No ordinary employee-login callback.
- Before and after verification, SELECT-only checks require the originating enabled platform administrator/authVersion, exact active impersonation and usable enterprise. Only that original authenticated session can read the proof and separately confirm recovery; phone cannot access confirmation.
- Anonymous legacy entry routes to the phone explanation rather than password login. Only three exact paths are public. Phone shows results without recovery or account navigation. Same-page fragment navigation is handled once.
- Extend existing tests, browser harness and exact CI scope. No provider API, recovery transaction, schema, dependency, employee-login or deployment configuration changes. DATABASE_CHANGE=NONE. No production/provider operations.

## Verification

17 identity/provider/phone-route tests PASS: tampering, replay, wrong tenant/session, source expiry/revocation, origin, cookie isolation and no platform session minting. Six employee-entry/session regressions and V1 authentication-boundary acceptance PASS.

Actual local Next + Edge with two independent browser contexts and a 31-migration synthetic PostgreSQL: 9/9 PASS_TEST. Password redirect removed; authenticated fragment issuance; wrong-origin rejection; independent phone cookie and one-use claim; simulated official OAuth; phone confirm401; original-desktop result; callback replay; no account/binding/intent/audit writes, cancelled1000002 retained; revoked sponsor hides proof. Tencent was simulated; real phone acceptance NOT_VERIFIED.

First browser attempt found same-page fragment navigation did not remount. Fixed hashchange handling and reran all nine affected checks. Sandbox initdb initially failed restricted-token creation; elevated task-only local launch succeeded. No safety assertion relaxed. Temporary environment is closed after evidence preservation. Bounded ephemeral single-process proof fails closed on restart.

Evidence: docs/acceptance/2026-11-07-admin-phone-mobile.png and 2026-11-07-admin-phone-handoff.json. Cloud results, cleanup and production eligibility are updated in unique Master as completed.

## Acceptance boundary

Do not claim the new phone route exists in production until released. Finish GitHub gates, applicable version/owner acceptance and backup/space/rollback conditions before switching. The v1.4.30 receipt cannot cover a new artifact. Then generate one fresh challenge from the authenticated target session and supply one phone link. Bare entry cannot choose a tenant or grant recovery. Identity success is not active authorization; recovery still requires explicit consent and unchanged transaction checks.

## Related Versions / original context read

- 2026-11-07-admin-identity-recovery: exact provider checks and recovery authority retained; correct same-browser assumption.
- 2026-11-07-installed-authorization-handoff: installed website path is not consent; no reinstall/preauthorization/old AuthCode consumption.
- 2026-11-01-pr92-ci-scope: exact candidate scope, no stale deployment profile or relaxed checks.
- 2026-11-01-wecom-formal-transition-database: cancellation ordering/audited transactions unchanged.
- 2026-11-06-v1429-deployment-binding and 2026-11-05-wecom-callback-observation: distinguish production identity, consumed approval and real callback evidence.

UNIQUE_GOAL=原配精材管理员手机核验及正式授权登录；DEVIATION_VALUE=0；DEVIATION_STATUS=限定入口修复；GOAL_PROGRESS=本地隔离浏览器通过；PROGRESS_DELTA=覆盖Cookie隔离缺口；已完成=最小代码和隔离验证；BLOCKER=云端及正式发布/真实管理员验收未完成；NEXT_SINGLE_ACTION=精确候选GitHub门禁。

Final review bounded the new public challenge request stream to200bytes before parsing (including missing Content-Length), with malformed/oversized input rejected before claim. Runtime freeze now038f419cdff4e78cc17a6a252f51acc9fd35e1da;17focused tests rerun PASS. This does not alter the verified normal browser flow. DraftPR100 opened; cloud validation will use the updated exact head, superseding the earlier in-progress head.

## Owner preview access correction (2026-11-07)

Owner phone acceptance remains FAILED / pending recheck. Related Versions: this same PR100 phone handoff candidate remains unchanged; only its temporary local preview proxy was corrected. The previous proxy rejected any page query and root entry; both reproduced the reported text. Original mobile request was not logged, so its exact branch is UNKNOWN. Fixed query stripping and root-only redirect, retained API/write denial. Clean external mobile-sized Edge rendering passed three paths, with all assets loaded and no password form or API calls. Evidence: ../acceptance/2026-11-07-pr100-preview-proxy-fixed.json and .png. No merge, tag, production deploy or authorization restoration. See unique Master for active URL and expiry.

## Owner page accepted and official artifact verified

Owner confirmed the actual phone WeCom page displays correctly without preview denial/password input. Page accessibility/display only is PASS_REAL; administrator identity/permission and OAuth remain NOT_VERIFIED. Conditional release approval became effective. PR100 merged c750f9e2ec62d037587dda34680777576f67f561, identical accepted tree. v1.4.31 BUILD_ID c750f9e2ec62; official digest bd18c22670c67a22f606ccacabe4c74e1359e23ac919ffdf390c9cff6f5291e1. Run42381649019 both build and independent verification succeeded, no skipped steps. Production remainsv1.4.30. Exact cutover approval and new capacity exception remain pending; no production or recovery writes. See ../acceptance/2026-11-07-v1431-formal-artifact.json and ../acceptance/2026-11-07-v1431-production-confirmation.md. Temporary owner preview is closed and its generated cache/tool removed; evidence retained.

## v1.4.31 approved deployment tooling

Owner explicitly approved exact c750f9e2 / bd18c226 switch, one-use capacity exception, two identified exited candidate containers only, backup/restore, <=3.5GiB total growth including preparation and >=4GiB reserve. Adaptation changes only existing supervisor target/version/digest/path/receipt and corresponding exact tests/CI profile; default gates and runtime remain unchanged. 65 local relevant checks and package/lock contract25negative probes PASS. Current production remainsv1.4.30 pending cloud tool checks and dynamic gates. Related Versions: v1.4.30 deployment binding demonstrates existing audited supervisor, reused without redesign.

## Production acceptance — v1.4.31 / 23:14CST

Exact approved c750f9e2/bd18c226 deployed through reviewed PR101 tooling. Formal runner and independent readback passed, three services healthy, unchanged authorization/binding hashes and unrelated services. Fresh encrypted backup, isolated real restore and migration rehearsal passed; rollback v1.4.30 plus original configuration retained. Observed growth2.69GiB/minimumfree8.40GiB within approved3.5GiB/4GiB limits. Public phone page and9resources accessible; real administrator OAuth remains NOT_VERIFIED. Computer Use stopped because it could not identify the current browser URL; no bypass or challenge creation. Owner asked once to generate the5minute phone challenge in the authenticated target session. No recovery executed. Full evidence: ../acceptance/2026-11-07-v1431-production-result.json; current action tracked only in unique Master.
