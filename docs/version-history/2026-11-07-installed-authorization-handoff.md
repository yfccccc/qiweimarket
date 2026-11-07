# INSTALLED_AUTHORIZATION_HANDOFF_20261107

## Official application administrators, operator still unverified (2026-11-07 15:33 CST)

Source: authorized single POST /cgi-bin/service/get_admin_list, request auth_corpid exactly matched Yuanpei's known full CorpID (display wpBti9Dw…N42w), AgentID1000014, Suitewwae11000262742fc3, Tenantcmuhz51bl0000ox0rj6jluaqv. Ticket event07:28:32UTC, saved07:28:32.925UTC, age270s; existing verified instruction credential store. One suite token callHTTP200/264ms/expires7200; one administrator callHTTP200/289ms/errcode0. Started07:33:02.011UTC, finished07:33:02.570UTC. OAuth calls0, production writes0. No token persisted/exported; no retries.

| Official userid (open_userid identical) | auth_type | Name/operator association |
| --- | --- | --- |
| woBti9DwAAFhuXemQpecsZzBYk5r-P_A | 1 | UNKNOWN |
| woBti9DwAAKOiF0zywS08xlVDdpkcYQw | 1 | UNKNOWN |
| woBti9DwAAKmXl2P1bxhX_c2u7XCO2Fw | 1 | UNKNOWN |

Official current documentation https://developer.work.weixin.qq.com/document/path/100073 (updated2026-09-10) defines1=application management permission,0=message sending permission; not corporate super-admin proof. It deprecates the suite-token endpoint in favor of /cgi-bin/agent/get_admin_list with an enterprise application access_token. This round honored the specifically approved older endpoint once, successfully; no new enterprise token or fallback call was made.

Current operator CorpID/UserID has NOT been established via OAuth. Existing callback /api/wecom/oauth/callback may automatically fetch another token and onboard/write accounts or bindings for active corporations; it has no read-only identity-only output. It was not invoked. Do not equate the three administrator IDs with the named operator, or the earlier screenshot's display names. No controlled recovery page, formal_pending, authorization restoration or application code changes this round. Unique blocker is a safe read-only OAuth identity capture/match path; candidate recovery remains BLOCKED.

## Real installed-branch observation superseding the pending preview (2026-11-07)

Owner reports the unique 15:12:45 CST preview opened "你已添加该应用", with only "前往查看", then existing Agent1000014 professional app details (administrator authorization, 5 users, expires 2027-10-28). No new confirmation page was presented. This is owner-observed installation evidence, not a fresh grant or completed local conversion.

Production SELECT-only verification at 15:22:27 CST: since 15:12:45, zero new/updated suite attempts, zero target/unresolved-corp notifications and zero target intents. Target exchanged count remains12. Historical authorization remains Agent1000002/cancelled, updated2026-10-28 10:17:58.647CST. Latest formal intent597633180f50 remains unclaimed/unconsumed and expired13:26:18. Application/Caddy logs have no matching lines; they are not exhaustive HTTP access telemetry. No claim that Tencent never sent a request or generated an unreceived code. Query source: workspace release-artifacts/callback-observation-20261105/preview-followup-readonly.cjs; outputs contain no credentials.

Official documents90597/100964 were read again: website confirmation returns auth_code via redirect_uri rather than create_auth; change_auth reports actual visibility/authorization-mode/permission changes, with no new AuthCode. No documented general re-confirmation route for this installed, unchanged application was established. Stop repeating this install/preauthorization route. Do not infer a universal Tencent prohibition from this one observation.

Lowest-impact alternative for evaluation: reconcile an already-installed official grant under newly verified target-company administrator identity and explicit recovery consent, current official grant data and cancellation ordering, retaining history and reusing the existing transaction where safe. This is a proposed application recovery path, not a verified Tencent reauthorization feature; current code does not implement it and it is not authorized for production execution. No configuration changes, new token/API calls, deployment, auth-code consumption or production writes in this follow-up.

## Follow-up: preview prerequisite and callback expiry (2026-11-07)

Preview remains D / NOT_EXECUTED. The provider token cache is a private in-process Map, with no existing read-only accessor or persistent suite-token field. The earlier one-shot official query retained no token. This does not prove the running process has no token; it means no safely accessible valid token was established. The existing getPreAuthCode automatically obtains a new token on cache miss, which this round explicitly forbids. No provider call, preview URL, production intent, browser submission or deployment was performed.

Local callback now rejects missing, duplicate, malformed, non-positive or unsafe expires_in values. Its deadline is calculated from callback receipt and capped by the persisted binding intent and existing 10-minute code limit; pending attempts cannot have their deadline extended by replay. The exchange rechecks expiry after claim acquisition. Cookie/state/Suite/Corp/Tenant checks remain in place. No production schema/data changes.

Changed this round: app/api/wecom/install/callback/route.ts, lib/wecom/authorization-service.ts, scripts/wecom-test-reauthorization.test.js (including realistic expires_in in existing synthetic requests). Focused `node --test --test-timeout=45000 --test-name-pattern='browser expires_in' scripts/wecom-test-reauthorization.test.js`: 5/5 PASS, 0 failures; TypeScript no-emit PASS; diff whitespace check PASS. The previous 79+14 suites were not rerun. All new provider operations were synthetic. No commit or push.

2026-11-07 / Codex. LOCAL_VALIDATED_PARTIAL_FIX; BLOCKED_REAL_INSTALLED_CONFIRMATION.
Branch: codex/installed-authorization-handoff, starting HEAD caf130fdba0adbedbe6d926ae431d6192a002e29 (unreleased PR97 ancestry). No push, merge, release or production operation. No implicit approval of PR97.

## Objective and official paths

Connect a new real administrator confirmation to the original tenant without uninstalling, reinstalling or consuming historical codes. Scope is local correction and synthetic isolated validation. Real Tencent/phone and owner acceptance remain required.

Directly retrieved official sources, November 7:
- https://developer.work.weixin.qq.com/document/path/100964 — current authorization event documentation, last updated 2025/05/20. Located through the official navigation after old 91116/90642 URLs returned page shells. Mirrors were navigation clues only.
- https://developer.work.weixin.qq.com/document/path/90597 — website authorization uses redirect_uri/auth_code, with alphanumeric state limited to 128 bytes.

| Path | Verified contract and project compatibility | Decision |
| --- | --- | --- |
| change_auth | Real authorization/visibility changes trigger an event, without new AuthCode. Suite/Corp/time/State are documented. Current refreshAuthorization requires active. No evidence guarantees a console change echoes a newly issued formal intent's State. | Cannot restore cancelled based on query success or time proximity. No permission change requested or made. |
| Provider website | Explicit confirmation returns auth_code to redirect_uri; no create_auth notification is expected for this path. Existing formal entry and transaction are reusable. | Sole recommended path to validate. Official documentation does not guarantee a fresh confirmation/code for an already-installed app. Current applicability remains UNKNOWN; no real attempt made. |
| App marketplace | Successful market authorization produces create_auth. An already-installed app being opened does not prove a new grant. The worker cannot transfer unbound events to browser-only formal intents. | Not selected; no repeat installation or invented event association. |

The Agent1000014 query proves identity, not a fresh administrator confirmation. Do not ask the administrator to click now. After candidate review, authorized release and verified entry availability, only one real administrator confirmation through the target tenant's formal website entry is appropriate. If Tencent shows only “already installed” or requires removal/reinstall, stop without changing installation.

## CHANGE_SCOPE / DATABASE_CHANGE

Six runtime files:
- lib/wecom/authorization-response.ts: inspect all agent entries; reject absent/invalid or multiple entries, never pick array index zero or hardcode Yuanpei/1000014.
- lib/wecom/provider-client.ts / authorizationDetails: return the complete successful response for encrypted archival. Invalid mapping remains staged for diagnosis instead of losing a one-time exchange. No extra Tencent call.
- lib/wecom/authorization-service.ts / persistExchangeResult: transactionally persist the exchange and its AES-GCM encrypted complete response in existing AccountAuditEvent. No plaintext response or credentials logged.
- Same service / provisionAuthorization: only an already-qualified formal intent can use its exact archived response; validate Corp/Suite/permanent credential/Agent and numeric auth_mode=0. Before updating the canonical authorization, append its complete encrypted previous snapshot, including old Agent/cancelledAt/credential ciphertext, and an intent/actor/receipt-linked completion audit. Audit and activation roll back together. This path never updates old audits. The canonical row still changes under the original transaction; it is not a second canonical row, and it is not a claim that the original canonical row stays cancelled after successful conversion.
- lib/wecom/browser-state.ts: correct a demonstrated transport mismatch: old target-shaped formal state was 218 bytes with punctuation. New canonical base62 state is 117 alphanumeric bytes for a 32-byte CorpID. Retain full HMAC-SHA256, 18 random bytes, configured Suite binding, Corp binding and ten-minute validity. Reject tampering, noncanonical/overlength inputs and wrong Suite. Legacy callbacks retain only their original validity window. This is not a proven explanation of Tencent's “already installed” page.
- lib/wecom/tenant-binding-intent.ts and app/api/wecom/install/callback/route.ts: shared formal-state recognition, retaining signature/Cookie/claim/expiry checks. Ordinary/test/OAuth state encoding is unchanged.

Four test files changed: wecom-test-reauthorization.test.js, wecom-formal-transition-database.js, wecom-authorization-runtime.test.js, wecom-authorization-notification.test.js. Added real assertions for new behavior; fixture dependency/classifier updates preserve previous assertions. The notification fixture now surfaces early browser rejection instead of hanging before claim.

DATABASE_CHANGE=NONE: reuse existing audit table and encryption; no schema/migration or production write. Future approved formal completion preserves old history as an encrypted audit snapshot while updating the canonical authorization transactionally. No automatic backfill/consumption of the 12 old attempts. No new change_auth activation path, global bypass, AgentID hardcode, permission expansion or unrelated business change.

## Actual validation and failures

- Final automated suite: 79/79 PASS, 0 FAIL, 0 SKIP; six test files covering provider/formal/test/ordinary states, notification ACK/recovery, tenant binding, runtime and session context. Tencent and in-memory storage responses are synthetic.
- Final PostgreSQL 17.4 suite: 14/14 PASS, 0 FAIL; actual local transactions, cancellation from active/cancelled, duplicate/concurrent states, DB exception/backend termination rollback, process recovery, historical snapshot/response persistence, wrong Corp and other enterprise/member preservation. Tencent is mocked and network calls forbidden. This is not real Tencent acceptance.
- TypeScript no-emit PASS (exit0), git diff --check PASS. Full build/CI/release not claimed or executed.
- Ten requested categories covered: valid formal conversion; ordinary/expired intent denial; unbound test guard denial; missing/ambiguous Agent denial; wrong Corp/Suite; no duplicate effects; cancellation priority; real rollback; retained audit; unchanged other enterprise/bindings. Formal callback replay remains a safe rejection with no duplicate effect, not a second success.
- Initial runtime fixture failed because the parser dependency was absent; notification fixture lacked the new classifier and waited for a claim. Fixed fixture contracts without weakening assertions. A hung task-only Node test was stopped and final tests ran with a 45-second per-test timeout.
- Initial initdb was blocked by the sandbox restricted-token mechanism. Authorized local startup succeeded. A synthetic database name containing an extra underscore failed the existing name guard before test writes; renaming that task database to an allowed test name resolved it. No guard was disabled.

Evidence under workspace release-artifacts/callback-observation-20261105: installed-handoff-final-tests.log, installed-handoff-database-final.log, installed-handoff-types-final.log. Earlier fixture failures remain in installed-handoff-regression.log and installed-handoff-init-sandbox-failure.log.

Reused D:/tools/pgsql17/pgsql/bin, localhost127.0.0.1:55493, synthetic data/keys only. Temporary cluster and both databases stopped and removed; 81,304,140 bytes removed. No Docker/WSL startup, dependency installation, production connection or other-service interruption. Historical workspace files retained.

## Remaining blocker and acceptance

No currently verified non-destructive Tencent confirmation has completed for the installed enterprise. The local patch is therefore partial, not a deploy-ready resolution or FULLY_ACCEPTED. Query auth_mode=0 alone is not current operator confirmation. No expired intent or old exchange is eligible under this patch.

Live acceptance requires a new confirmed event bound to a fresh valid intent, exact Suite/Corp/Tenant, official Agent1000014/auth_mode0, no newer/tied cancellation, committed authorization and preserved history, unchanged customers/bindings, then real employee phone OAuth, correct tenant/workbench/customer access and isolation. No such live result is claimed.

Unique next action: verify the non-destructive website confirmation available to an already-installed enterprise using the corrected protocol contract, before asking for another real click or publishing/deploying the partial candidate. Do not choose an undocumented URL or change permissions just to generate a notification.

## Related Versions / originals read

- 2026-11-07-data-callback-receiver: latest GET receiver candidate remains separate/unpromoted.
- 2026-11-06-v1429-deployment-binding: consumed deployment approval cannot authorize this change.
- 2026-11-05-wecom-callback-observation: preserve existing logs and POST behavior.
- 2026-11-01-wecom-formal-transition and its database record: reuse formal transaction and cancellation ordering; actual Tencent remained pending.
- 2026-10-14-test-authorization-contract-fix: durable browser-only test protection is intentional.
- 2026-10-28-wecom-callback-ack-recovery: retain durable ACK distinct from business success.

UNIQUE_GOAL=原配精材无卸载正式授权衔接
DEVIATION_VALUE=0
DEVIATION_STATUS=仅本地修复与隔离测试，生产未变
GOAL_PROGRESS=协议、响应留存和历史审计修复已验证；真实衔接仍BLOCKED
PROGRESS_DELTA=正式state117字节、完整加密响应、管理员模式校验及历史快照；79+14测试通过
已完成=三路径核查、本地修复、真实隔离事务验证及临时资源清理
BLOCKER=已安装企业尚无新的可信正式确认；真实授权/手机登录未验收
NEXT_SINGLE_ACTION=核实已安装企业网站正式确认的受支持入口
