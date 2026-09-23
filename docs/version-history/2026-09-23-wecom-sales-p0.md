# WECOM_SALES_P0

- Date: 2026-09-23
- Status: LOCAL_ACCEPTANCE_COMPLETE_DRAFT_PR_CI_BLOCKED; no production deployment authorized by this task.
- Branch: codex/v1.1.3-wecom-sales-p0
- Development base: main 612403ce36784db758926ba2d80d080e603f65fa.
- The request calls this work v1.1.3, but that release already exists. No official version/tag is assigned or overwritten. Actual production remains v1.1.4-rc3, with the existing session-revocation-compatible rollback; v1.1.2 is historical, not a safe direct rollback after account recovery.

## Capability audit (before implementation)

| Requirement | Official capability and implementation boundary |
| --- | --- |
| Four native chat-bottom buttons | Use configured official customer chat toolbar entries opening four views of the same application. The application cannot inject buttons into the native chat composer. Four in-page tabs are not evidence that the provider toolbar is configured. |
| Current customer | `getCurExternalContact` is supported at `contact_profile` / `single_chat_tools` with application registration, customer-basic-information permission, and a member enabled for customer contact. It returns an external user identifier, not chat text. Server lookup stays under the signed-in tenant and provider binding. |
| Customer switching | Re-read official context on foreground/resume and before actions; invalidate earlier asynchronous work. A→B→A must not revive A's earlier in-flight request. |
| Automatic chat content | BLOCKED_CURRENT_CAPABILITY. Existing OAuth/JS-SDK integration has no conversation-content authorization/SDK. Do not scrape clients or pretend the current-customer identifier contains messages. |
| Authorized content API | Current official data/intelligence-zone documentation requires separate application permission, authorized conversation members, public-key setup, the zone SDK, and consent handling. No new paid service, credentials, customer-message collection or production configuration is authorized here. |
| Sending | Copy and edit only in this iteration. `sendChatMessage` sends a message; it is not a safe assumption that it merely fills the composer. Never invoke it automatically. |
| Desktop/mobile | Official entry/context checks determine availability, not user-agent simulation. Responsive browser checks and synthetic SDK tests are local evidence only; both real clients remain owner acceptance items. |

Sources fetched directly from official documentation on 2026-09-23:

- https://developer.work.weixin.qq.com/document/path/100732 (current external contact and required permissions/entries)
- https://developer.work.weixin.qq.com/document/path/100735 (chat-toolbar message sending, including client-specific limitations)
- https://developer.work.weixin.qq.com/document/path/101365 (current conversation-content API requirements)
- https://developer.work.weixin.qq.com/document/path/99826 (external participant consent)
- https://developer.work.weixin.qq.com/document/path/95652 (interface licenses; authorization is not a license)

## Scope and acceptance

One sales loop: current customer → salesperson-provided communication → suggestions/extracted draft → explicit edit/confirm or ignore → durable follow-up → next analysis uses confirmed history. Separate generated suggestions from official follow-up records. Reuse current authentication, knowledge retrieval, analysis, and data models where safe. Preserve the existing desktop flow. No deployment, application reinstall, Suite credential change or production test data.

DESIRED_UX=four native entries and automatic authorized chat context.
ACTUAL_WECOM_CAPABILITY=official configured chat toolbar plus conditional external-contact identity; no ordinary JS-SDK chat-body reader.
IMPLEMENTED_UX=four in-page tabs at official-compatible toolbar URLs; verified external-contact mapping when authorized; explicit manual-customer fallback and salesperson-pasted communication.
REAL_ACCEPTANCE=BLOCKED_OWNER_ACCEPTANCE_MISSING.

## Related Versions and records read

- V113_PRODUCTION_RELEASE (2026-09-21, ongoing Master): preserves current production identity, account/session recovery and the real installed enterprise. No historical downgrade.
- WECOM_INSTALL_RECOVERY_V1 (2026-09-20): preserves active-only login, durable authorization and exact tenant keys.
- V112_RELEASE_PREPARATION (2026-09-15): preserves desktop administration and knowledge scope.
- WECOM_THIRD_PARTY_FIRST_AUTH_V1 (2026-09-14): reuses official SDK and tenant-bound customer identity; prior synthetic tests never proved real chat access.

## Validation and rollback

Local results below. The incremental schema change was checked with existing data, legacy writes and a transactionally reversed DDL probe in a local-only database. Production rollback assets are untouched. A draft PR and local tests do not authorize merge or deployment; external capability blockers remain explicit.

## Implemented path and precise limitations

- Entries: `/wecom-sidebar/reply`, `/wecom-sidebar/advisor`, `/wecom-sidebar/arsenal`, `/wecom-sidebar/action-log`. The old `/wecom-sidebar/customer-sandbox` entry now opens the advisor. Existing tenant-scoped customer deep links remain supported; foreign customer/pack identifiers return 404. The SDK identity takes priority over a manual deep link when available.
- Context: one component owns all four tabs. Foreground/resume, periodic visible-page inspection and pre-action SDK inspection clear prior context; monotonically increasing revisions reject stale responses, including A→B→A. No browser-supplied tenant identity is trusted. The server independently checks the active suite/corp/member binding and official external-contact/follower relationship. No contact is created before the explicit add action; the existing tenant/external-ID unique key deduplicates creation.
- Content: no automatic chat capture. Sales supplies up to 4,000 characters; deterministic extraction preserves source spans (including questions/conditions), labels them as proposals, and skips greetings with no structured information. This is not a claim of model-powered autonomous chat extraction. Fields cover summary, project/place, requirements, quantity, budget, time, commitments, objections, stakeholders, decisions and next action. Sales must check conflicting or repeated source spans before confirming.
- Confirmation: drafts are separate from `BattleRecord`. Per-member/customer/source uniqueness prevents repeated reminders. Confirm/ignore use a database transaction and transaction-scoped lock across processes. Confirmation saves the edited fields, confirmer, timestamp and source reference, then updates confirmed customer context atomically. Ignored/confirmed items cannot be revived by repeated input. Other members' pending drafts are not exposed.
- Suggestions: reuse the existing analysis and tenant knowledge retrieval. The new path supplies only sales-confirmed history and never invokes the legacy auto-record endpoint. Three suggestions support edit/copy; no SDK sending call is present. Knowledge failure has an explicit warning and opt-in citation-free fallback; the old desktop default is unchanged. Imported source assets retain their existing live authorization/human-copy workflow, not a generic copy shortcut.
- SDK errors distinguish missing login, inactive authorization, missing/ambiguous member binding, license failure and customer-context failure. Tokens, provider bodies and chat text are not logged. Source data is rendered as text; ordinary material links use the existing HTTP(S)-only URL sanitizer.
- Existing desktop historical suggestions remain intact and available via the desktop history link. They are not retroactively relabelled as sales-confirmed facts. Website/member auth, authVersion, WeCom install/recovery and production tenant data are unchanged.

## Local evidence

Environment: Windows, Node 24.14.1, installed Chrome (Playwright), dedicated PostgreSQL 17 on `127.0.0.1:55441/sales_p0`. Only synthetic enterprises/users/customers were created. `AUTH_MODE=required`; credentials generated in process memory; no production credentials. Local analysis used existing v2 reasoning; no paid model invocation. GitHub uses Linux/Node 22.18.0/PostgreSQL 16; local evidence is not labelled GitHub CI.

| Evidence | Result |
| --- | --- |
| Five `wecom-sales-p0-*.test.js` files | 22 Node test cases PASS_LOCAL: extraction, input boundaries, context mapping, provider pagination and member matching, errors, source-asset restrictions, SDK signature origin/auth/license classification |
| `wecom-sales-p0-database.js` | 14 scenarios PASS_LOCAL: independent-process staging/confirmation deduplication, no unconfirmed official writes, tenant constraints, edit provenance, ignore/retry, transaction failure/recovery, additive migration rollback probe, real knowledge-query fault with legacy default preserved |
| Browser + HTTP main loop | 12 scenarios PASS_LOCAL: real password roles, API isolation, knowledge upload/retrieval, four entries, editable suggestions, confirmation, refresh, A/B switch, mobile width, logout, re-login persistence, disabled old session |
| Extended browser cases | 4 additional scenarios PASS_LOCAL: delayed A response after A→B→A, persistent ignore, AI failure with usable followups, safe old deep links |
| Admin browser regression | PASS_LOCAL: overview/members/knowledge/materials plus enterprise identity |
| Legacy Sales HTTP | PASS_LOCAL: real employee session, old analysis endpoint, existing record persisted, no new-workspace draft inserted |
| Prisma schema / migration | validate PASS_LOCAL; all 16 migrations applied successfully to dedicated empty database |
| Build / TypeScript | final optimized local build and TypeScript PASS_LOCAL, including SDK error classification |
| Existing knowledge, WeCom third-party, sidebar contracts | PASS_LOCAL; third-party suite run without its separate database-recovery subcases, those marked NOT_RUN |
| Existing multi-tenant application regression | PASS_LOCAL, cross-tenant leakage 0; its own synthetic fixtures cleaned |
| Real PC / mobile WeCom | NOT_TESTED; browser viewport and mocked provider transport are not substitutes |

Browser evidence: `docs/acceptance/20260923-sales-p0-desktop.png`, `docs/acceptance/20260923-sales-p0-mobile.png`. Captured before a small header-spacing correction; functional evidence comes from requests and database assertions, not screenshots alone.

### Baseline failures preserved

Compared with main `612403ce36784db758926ba2d80d080e603f65fa` under the same local runtime. Baseline source reads were supplied directly from `git show` into the existing runners, without another repository copy or editing assertions. Both baseline and current tree fail:

1. `test:auth-mode`: stale source regex expects `createMarketClawSession(authenticatedEmail, subject)` exactly; current main already passes authVersion arguments. Real required-mode/password/session behavior was separately checked.
2. `test:rc11-api-state-tenant`: old mock omits an error constructor used by `instanceof`, producing `TypeError: Right-hand side of instanceof is not an object` instead of its expected authentication error.
3. `test:local-loop`: old source-string expectation `下一步怎么做` is absent in the unchanged desktop component. Later source contracts also assume all WeCom pages directly render BattleConsole; this iteration intentionally uses a shared confirmation workspace with separate real HTTP/browser boundary tests. Do not describe this legacy script as passing.

These are not silently waived for release, assertions were not deleted, and branch protection/required checks were not modified. A release-scope rule for a future unique official version has not been authorized or invented by reusing v1.1.3.

## Migration compatibility and rollback

`20260923110000_sales_followup_drafts` adds only a draft table, its indices, status/transition checks and composite tenant/pack/customer/user foreign keys. Existing tables and authVersion values are not rewritten. Confirmed records continue to use existing BattleRecord fields. The local rollback probe dropped the new table only inside an intentionally aborted transaction and verified existing customer data plus restored drafts afterwards; no production rollback was attempted.

For application rollback, retain the new table and any new business writes. Do not restore an old database over live writes or remove password/session revocation state. Only an unused isolated database can reverse the additive table after explicitly checking no drafts were written. Production rollback remains the current session-revocation-compatible version, not historical v1.1.2. No official image or release version was created.

## Owner/platform gates and next action

CHAT_CONTEXT=BLOCKED_CURRENT_CAPABILITY. Required permissions/consents/configuration for lawful automatic chat content are absent from the current proven integration. Do not buy or enable a new service, scrape messages, reinstall, or change the active authorization to claim completion.

PC_WECOM=NOT_TESTED; MOBILE_WECOM=NOT_TESTED; WECOM_SALES_LOOP=BLOCKED_OWNER_ACCEPTANCE_MISSING. The actual installed enterprise's OAuth login was still pending before this development task; this local work does not resolve or claim that acceptance.

Before a real-platform acceptance round, the owner must decide whether to accept the explicit paste-based content fallback. The approved independent test origin then needs official trusted-domain/toolbar configuration and real eligible members; none was modified in this task. After that, validate both real clients through actual customer chats. No merge/deployment is authorized by local results.

Additional official source: https://developer.work.weixin.qq.com/document/path/92114 (customer detail: customer-basic-information permission, visible follower scope, pagination; checked 2026-09-23).
Final local inventory: 54 distinct new acceptance scenarios passed (22 unit/contract, 14 database, 18 unique browser/HTTP). Scope guard PASS_LOCAL with all 37 intended files staged; targeted credential-pattern scan PASS. Existing unrelated untracked operational files were not staged.

## GitHub delivery and final stop

- Code commit: `80d6879f9d801681afb58bf8814ebd93497995b5`.
- Draft PR: https://github.com/yinuocheng123-cloud/qiweimarket/pull/58 . No merge or production release.
- CI_STATUS=CI_BLOCKED_NOT_RUN. All 10 checks reported failure before executing any steps. Both workflow annotations explicitly report recent account-payment failure or spending-limit restriction. Do not call these code-test failures or passes; no recharge, forced success, protection change, or manual rerun was attempted.
- Observed runs: https://github.com/yinuocheng123-cloud/qiweimarket/actions/runs/35864472266 and https://github.com/yinuocheng123-cloud/qiweimarket/actions/runs/35864472252 . These refer to the code commit above. The subsequent documentation-only commit records this outcome without changing runtime/test implementation.
- Final build PASS_LOCAL includes the SDK error distinction. The original generated `tsconfig.json` / `next-env.d.ts` changes caused by isolated build directories were restored, not committed.
- Temporary-resource closeout: local test server and Chrome contexts stopped; dedicated PostgreSQL PID/data directory verified before stopping. Removed only this task's `.local-postgres/wecom-sales-p0` (68,488,727 bytes), `.next-sales-p0-test` (64,375,890 bytes) and `.next-sales-p0-build` (160,006,113 bytes), total 292,870,730 bytes. Synthetic data was disposable; evidence/screenshots/source retained. Existing operational files, shared caches, Docker assets, credentials, databases and production resources were untouched.
- DEPLOY_TEST_ENV=PASS_LOCAL_EPHEMERAL_ENDED. No persistent/public WeCom test origin was configured. Reproduction: create the dedicated loopback test database named `sales_p0` on port `55441`, apply migrations, generate Prisma client, then run the three `test:wecom-sales-p0*` scripts with that DATABASE_URL. Browser tests require installed Chrome (or PLAYWRIGHT_CHANNEL). Never point fixture scripts at a business database.
- NEXT_SINGLE_ACTION=review Draft PR #58 and decide whether the explicit sales-paste fallback is acceptable before arranging a separately approved real-WeCom acceptance environment. Real chat capture and owner acceptance remain incomplete; stop development here rather than manufacture platform capability.