# WECOM_ENTRY_RECOVERY_V1424

- Date: 2026-10-23. Status: local repair candidate; production remains v1.4.23. New release tag/image not created.
- UNIQUE_GOAL: repair the actual employee's WeCom customer entry while retaining tenant/customer permissions and existing customer records.
- Scope update: owner paused Huawei login, quotation, capacity attribution and all further cleanup. Do not wait for cloud login. Keep existing capacity/security gates. Finish the applicable repair, local acceptance and GitHub checks; no deployment when capacity fails.
- Production baseline: v1.4.23 / `686d8a460a718087cdd92ffa78bf152c1742cb81`; current main before repair `35a7ab2882f7e35c57474b47bde467e2c6563c3f`. PR #86 remains a separate documentation archive.

## Incident evidence and limits

The supplied employee is ChengDaoAo in 云木宝. Actual production OAuth events at 19:34–19:36 and the reopened session at 20:26–20:35 resolve to the same hashed member/tenant references. The exact bound enterprise and member are enabled, uniquely bound, and authorized. Official read-only `get_auth_info` returns one MarketClaw app, AgentID `1000002`; the bound encrypted employee is in its `allow_user` and in the customer-contact usage list, with official user status 1. No member role, binding, customer owner, permanent code or authorization scope was changed.

The production authorization row has `agentId=null`. In the deployed signature route this deterministically reaches `403 / MEMBER_FORBIDDEN` before signature/provider calls. The UI incorrectly translates that shared code into no permission for the current customer. A separate origin/path rejection also returns an unclassified 403 that the old client mislabels. See [sanitized diagnosis](../acceptance/2026-10-23-wecom-entry-diagnosis.json).

Historical request HTTP/application/upstream codes were **not captured** by the old route. Current relevant proxy logs do not provide that request trace. The 403/code above is a reproduced source/data condition, not a fabricated historical HTTP capture. OAuth confirms the observed bound employee; plaintext ChengDaoAo to encrypted `open_userid` conversion was not independently queried. Actual customer follower relationship is unverified because no actual external customer ID was captured.

License activation/type/expiry/trial/seats remain **PENDING_VERIFICATION**. The official license API needs a provider access token; the application has suite/corporate credentials, not a provider secret. Reading API documentation or successful app visibility/customer-contact calls does not establish license validity. No license purchase, activation or auto-allocation was performed.

## CHANGE_SCOPE

- `app/api/wecom/js-sdk-signature/route.ts`, `lib/wecom/provider-client.ts`: recover missing AgentID by reading official metadata through the existing exact active suite/corp authorization; require a single valid app and recheck authorization after the read. No inference from another enterprise, no DB rebinding, no role changes.
- `lib/sales/api-error.ts`, `lib/sales/customer-context.ts`, `app/api/sales/context/route.ts`, `lib/sales/wecom-context-client.ts`: distinguish login, enterprise authorization, binding, SDK/signature, license and actual customer-access errors. Minimal safe error telemetry contains operation, timestamp, HTTP status and codes only.
- `components/wecom-sales-page.tsx`, `components/wecom-sales-workspace.tsx`: explicit manual mode preserves a legitimately selected CRM customer across unrelated SDK probes/focus changes. Ordinary URL customer IDs still cannot override native chat identity. Returning to native recognition clears old content; manual customer switches clear draft/analysis/history state. Empty advisor does not fabricate AI judgment/action.
- `package.json`, `package-lock.json`: exact Next 16.4.2 plus its matching env/SWC packages only. React, TypeScript, Office dependencies and existing overrides unchanged. The hidden npm installation index incorrectly claimed the new version while actual Next was 16.3.8; rebuilding that generated index reconciled the three installed platform packages. Project lockfile retained.
- `scripts/release-production.ps1`, `deployment/shared-host/scripts/release-formal-slot.sh`, `common.sh`: connect the existing unchanged 35 GiB free AND <=70% used gate before transfer, before backup/unpack, before production migration and before activation. Execute threshold/negative tests against the actual PowerShell/shell path. No new release mechanism.
- `deployment/shared-host/READONLY_QUERY_AUTHORITY.properties` and `RUNTIME_DEPENDENCY_LOCK.properties`: regenerate the existing manifests after reviewing the capacity repair; exactly four hash entries change (common script, formal script and their dependent manifest). Initial GitHub shared-host check detected stale hashes; no checks or dependency classifications removed.
- `scripts/customer-context-acceptance.js`: align the existing source assertion with the explicit manual-entry contract; keep authenticated page lookup, no native override from a URL alone, and all database isolation tests. Release Gate found the old assertion depended on operand order; the behavior tests already cover manual versus native entry. No runtime modification.
- Existing focused tests and release-scope/dependency contracts are updated for this exact candidate. New browser acceptance uses the existing isolated local database and synthetic users only. No unrelated uncommitted files are included.

DATABASE_CHANGE: NONE for application schema or production data. No migration needed. Local synthetic administrator and salesperson test passwords were synchronized with the existing ignored fixture after detecting stale fixture credentials; only those two local identities/member authVersions changed. No password or hash is recorded here. Existing customer/history/handover evidence was retained.

## Validation

- Full installed TypeScript check: `node node_modules/typescript/bin/tsc --noEmit --incremental false` (final result recorded in evidence).
- Production-mode local build: `npm.cmd run build`, Next 16.4.2, independent database `127.0.0.1:55447/customer_handover_test`, existing `.next-customer-production` cache. No Docker/WSL started.
- `npm audit --omit=dev --audit-level=high`: PASS, zero vulnerabilities. [Official release](https://github.com/vercel/next.js/releases/tag/v16.4.2); the three advisories are [2464](https://github.com/vercel/next.js/security/advisories/GHSA-2464-fhr4-w9xw), [p3m5](https://github.com/vercel/next.js/security/advisories/GHSA-p3m5-59mp-jv5r), [673q](https://github.com/vercel/next.js/security/advisories/GHSA-673q-mjm6-r5xr).
- Focused unit/identity/context tests: 61 PASS. Existing sales P0 suite: 33 PASS. Existing current-conversation/identity/reauthorization group: 45 PASS before the final error-code-only clarification.
- Actual release-entry capacity tests: 10 PASS; low available, excessive use, invalid df and df failure block. Exact 35 GiB/70% continues; migration/switch guarded paths tested. No actual production transfer/deploy performed.
- Browser results: PASS on actual local production pages/database, fresh administrator and salesperson form logins, manual writes and re-login persistence, history pagination/search, desktop/mobile, SDK-failure manual save, disabled-member write 401, cross-enterprise reads/writes 404, preserved historical authors/times and owner. [Results](../acceptance/2026-10-23-wecom-entry-browser.json). Previous handover acceptance remains valid for unchanged owner/history/draft logic. Browser harness faults (stale fixture passwords, HTTP-client secure-cookie behavior, incomplete negative-test payload) were corrected without changing application authentication/permission rules; final negative test reuses an actual successful browser request body.
- Application/runtime freeze: `54a5c0230c85caf9db2b56eb2a6e1af9b7fbeb23`. Subsequent commits contain exact scope/dependency contracts and evidence only; the gate rejects runtime drift from this commit.
- Real employee WeCom post-fix flow, customer-session versus workbench behavior, actual customer follower relation, Tencent review and DataZone: **NOT VERIFIED**. Normal browser and synthetic SDK acceptance are explicitly separate.

## Release status and stopping boundary

Latest authorized pre-pause capacity observation: 2026-10-23 20:24:04 +08, available 13,372,496 KiB (about 12.753 GiB), used 89%; both gates fail. Current production app remains healthy v1.4.23. No additional scans, cleanup or expansion after owner pause. Do not transfer a release archive or deploy while blocked.

DEPLOY_STATUS=NOT_DEPLOYED; VERSION=v1.4.23 (unchanged production); ROLLBACK_READY=existing v1.4.22 assets retained; WECOM_BACKEND_CHANGED=false. No paid resources or real customer messages. Repair candidate: [PR #87](https://github.com/yinuocheng123-cloud/qiweimarket/pull/87), Draft; GitHub CI and Release Gate initiated for the committed candidate. PR #86 remains separate and unchanged. Release eligibility still requires final CI/Release Gate and actual capacity compliance; do not claim the local repair has taken effect online.

## Related Versions and retrieved originals

- `2026-10-22-customer-handover-v1423-release.md`: current deployed version, immutable identity, verified backup/restore and isolated handover evidence, original capacity gate omission. Reuse unchanged handover evidence and preserve current/rollback assets; PR #86 archive remains separate.
- `2026-10-22-customer-handover-local.md`: existing manual record/history pagination, same-enterprise visibility, owner handover, private draft and local fixture contracts. Reuse these, do not build another CRM.
- `2026-10-22-wecom-unified-identity-v1422.md`: unified identity and enterprise/member scope. Do not alter authentication or infer a member from display name.
- `2026-10-10-wecom-entry-recovery-v149.md`: preserve original OAuth entry, return/session recovery and server identity checks. The repair changes SDK/customer error handling, not the original auth/callback contract.

These original records, AGENTS.md, the clean rebuild charter and release standard were read; the index was used only for locating them.

## Round status

UNIQUE_GOAL=actual WeCom employee customer entry repair. DEVIATION_VALUE=0; DEVIATION_STATUS=WITHIN_SCOPE. GOAL_PROGRESS=production cause condition and local repair verified; GitHub candidate submitted, online effect pending. PROGRESS_DELTA=actual employee correlation and official app/member scope reads completed; local login/history/write/isolation acceptance passed. 已完成=local repair, Next security upgrade, actual release capacity guard tests and independent PR. BLOCKER=production capacity fails; provider license credential unavailable; real WeCom post-fix acceptance not yet possible. NEXT_SINGLE_ACTION=complete candidate GitHub checks while preserving production unchanged. Required real-entry acceptance remains NOT_VERIFIED; no additional local owner-acceptance approval requested.
