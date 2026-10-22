# CUSTOMER_HANDOVER_LOCAL_20261022

- Date / author: 2026-10-22 Asia/Shanghai / Codex, owner-authorized local development and isolated testing only.
- Status: LOCAL_BUSINESS_ACCEPTANCE_PASS; FULL_TYPECHECK_PASS; LOCAL_PRODUCTION_BUILD_PASS; BLOCKED_OWNER_ACCEPTANCE_MISSING.
- Baseline: `marketclaw-knowledge-office`, remote `yinuocheng123-cloud/qiweimarket`, branch `codex/wecom-unified-identity-v1422`, HEAD `3a4500b10423a42f694b1d11e795f69519c97731`. No branch switch, commit, push, PR, tag, release or production observation in this task.
- The two pre-existing modified v1.4.22 records and five untracked October 16 acceptance files were preserved. They are not part of this change.

## UNIQUE_GOAL

在既有 Customer / BattleRecord / SalesFollowupDraft 体系内完成记录完整、负责人明确、交接不断、跟进可见的本地候选。继续使用企业内部共享访问规则；负责人用于责任和我的客户筛选，不新增“只有负责人可访问”的权限规则。

## CHANGED_SCOPE

- `prisma/schema.prisma`, `prisma/migrations/20261022090000_customer_handover/migration.sql`: nullable customer owner, assignment version, management-only handover events, new-record author ID snapshot.
- `lib/customer-handover.ts`, `app/api/customers/[id]/assignment/route.ts`: current owner/creator, valid same-enterprise member options, paginated event history, enterprise-admin-only assignment, transactional version comparison and request deduplication. Serializes same-customer requests and locks involved membership rows during assignment. No change to due dates, stage, source, communication timestamps, record counts, private drafts or conversation ownership.
- `lib/customer-operations.ts`, `lib/sales/customer-context.ts`: new customers are explicitly owned by the creating member; historical rows remain unassigned. New manual records retain operator ID and existing name snapshot. Profile mutation consistently rejects disabled BusinessPacks. Existing raw communication, stage/tag and human-confirmation transactions remain authoritative.
- `app/api/customers/[id]/followups/route.ts`, `components/customer-operations/customer-history.tsx`: official BattleRecord history, newest-first stable tie ordering, query, total and 20-row pagination; raw content, actual result, pending facts, saved reply, next step/time and material references shown separately. Existing fact records cannot be overwritten through the reply-status PATCH path; corrections use an additional manual record referencing the original record number.
- `lib/battle-store.ts`, `app/api/battle/record/route.ts`, `lib/sales/followup-store.ts`: author IDs for new records, historical displayed author taken from original record snapshot; analysis-session proposals (including copied proposals) excluded from formal history and latest-execution context. Generating a proposal does not update confirmed customer situation or formal communication time. Existing proposal/reply UI and provider pipeline retained.
- `app/api/customers/route.ts`: owner-aware `scope=mine`, bounded pages with explicit `hasMore`; default enterprise sharing preserved.
- `lib/today-battle.ts`, `app/api/sales/today-battle/route.ts`, `app/page.tsx`, `components/today-battle-board.tsx`, `components/customer-operations/my-customers.tsx`: current-owner filtering, existing due/overdue priorities, paginated My Customers, focus/manual refresh. Private drafts from other executors are not used to replace the new owner's customer-level action. The existing top-ten board remains a selection, not the complete customer list.
- `components/customer-operations/customer-assignment.tsx`, `customer-profile-card.tsx`, `customer-operations.module.css`, `components/wecom-sales-workspace.tsx`: existing customer/advisor and follow-up entries gain assignment/history controls; retain four entry routes. The shared profile's extra AI auto-fetch is disabled in the WeCom workspace so this addition does not create another AI chain.
- `components/customer-operations/customer-manual-followup-form.tsx`: manual entry available while optional AI organization is in progress; late response ignored after manual takeover. A long pasted original remains intact while the editable summary stays within its existing 1500-character limit.
- `scripts/customer-handover-database.js`, `scripts/customer-handover-browser.js`: isolated synthetic real-database and real-browser checks. `scripts/customer-operations-database.js` fixes the obsolete assertion to reject pending AI drafts, allowing the existing confirmed formal-record association.
- `.gitignore`: ignore this task's local test assets. This record, version index and `docs/acceptance/2026-10-22-customer-handover-*` hold delivery evidence. Next-generated `next-env.d.ts` and `tsconfig.json` changes were restored to the original source.
- Incidental refactoring / authentication / OAuth / callback / JS-SDK / DataZone / external CRM: NONE. Initial feature validation reused the shared dependency tree. The technical closure below restores the existing lock into a project-local installation; no dependency specification was upgraded.

## DATA_CHANGE

ADD ONLY: `Customer.ownerUserId` nullable, `Customer.assignmentVersion` default 0, same-enterprise owner FK/index; `CustomerHandover` event table with request/version uniqueness and customer-enterprise FK; `BattleRecord.operatorUserId` nullable identity snapshot. No bulk attribution, historical-name rewrite, deletion or stage/source conversion. Historical author IDs remain null when not previously recorded; original operator names/times remain authoritative.

The new-customer rule is explicit: the current authenticated creating member is the first owner; creator and owner remain distinct fields thereafter. Historical ownerless customers display 待分配 until an administrator assigns them. New assignment targets must be enabled sales/admin members of the same enterprise with usable associated identity when present.

Migration executed only against a newly initialized PostgreSQL 17 cluster at `127.0.0.1:55447/customer_handover_test`. All 30 migrations applied; second deploy reported no pending migrations. No production credentials or data were used. Application rollback can retain these additive nullable fields/events; destructive reversal is not authorized and requires a separately verified backup/restoration decision.

## LOCAL_PREVIEW

- Address: `http://127.0.0.1:3214/wecom-sidebar/customer-sandbox?customerId=cmvjez3o5000fufzou0a8913t&context=manual`.
- Two dedicated Chrome contexts were opened with synthetic administrator and 小李 sessions using the unchanged password-login API; no passwords or session tokens are included in this record.
- Administrator: 参谋部 → 分配 / 调整负责人 → select member and confirm; expand 管理交接记录 and 查看正式沟通历史.
- Salesperson: 跟进记录 → input/paste → 直接人工记录 → fill actual outcome/next action → save; 工作台 → 今日作战 / 我的客户.
- Screenshots: `../acceptance/2026-10-22-customer-handover-desktop.png`, `../acceptance/2026-10-22-customer-handover-mobile.png`.
- Local runtime retained only for pending owner acceptance: Next dev bound to 127.0.0.1:3214, isolated PostgreSQL bound to 127.0.0.1:55447, synthetic fixture/browser helper under ignored `.local-customer-test`, build cache `.next-customer-test`. Approximately 163 MiB before opening the final preview windows. These remain needed for acceptance; after acceptance Codex should stop only these task processes and remove only these task-generated temporary assets. No Docker/WSL started and no historical resources removed.

## TEST_STATUS — original feature acceptance (technical limitations superseded below)

PASS:

- New migration chain and idempotent repeat; Prisma schema validation.
- Real database: distinct creator/owner, legacy remains unassigned, manual/raw multiline persistence, admin-only assignment, same-tenant target validation, foreign customer denial, three concurrent same-request retries produce one event, stale version and competing admin rejection, forced event-insert failure rolls back owner change, next action/time/stage/source preserved, current-owner today list, original author after rename/disable, private draft remains pending. Generated suggestion leaves confirmed customer fields untouched; formal record PATCH denied.
- Real Chrome / unchanged production password auth against synthetic data: desktop and 390px assignment, 小李 continued record, refresh and independent re-login persistence, original/new author and one new record, ordinary-member denial, disabled-member stale-page write rejection, foreign details/history/assignment/AI-context denial, My Customers consistency, private draft isolation, AI proposal excluded from history/latest execution, second history page and search; 390px no horizontal overflow. Screenshots visually inspected.
- Existing customer operations contract/database (including tags, stages and transaction failure), customer-context, customer-advice-cycle, today-battle acceptance.
- Current-conversation P0 plus followup-fact-boundary: 18/18 PASS, including customer switching, tenant/member boundaries and unchanged no-send behavior.
- Scope guard PASS (its existing indexed-file scope); whitespace diff check PASS. New files were separately inspected locally; no claim that indexed-only guard covered untracked files.

NOT PASSED / UNVERIFIED:

- Full TypeScript check fails on existing missing `officeparser`, `xlsx`, `fflate` and the consequent implicit-any diagnostics in `lib/knowledge/document-import.ts`. No new customer-operation diagnostic appeared. Evidence: `../acceptance/2026-10-22-customer-handover-typecheck.txt`. The reused local Next runtime reports 16.3.3 whereas the manifest pins 16.3.8; exact locked-dependency build is not verified. Do not present local preview as a release artifact.
- No full application release build, GitHub CI/Release Gate, real paid-model generation, real WeCom phone client/review replay or production acceptance was performed. Browser narrow viewport is not a physical phone/WeCom test.
- Owner acceptance is pending. This candidate is not eligible for production or official-branch merge.

Failures resolved within scope: initial browser locator/accessibility naming and duplicate React keys fixed; synthetic BusinessPack fixture needed its required ID; repeated pagination fixtures caused the expected-page assertion to fail and were made task-scoped/repeatable. An existing source-shape test expected `orderBy/take` first; property order was preserved without weakening its assertion. Existing manual-draft count assertion was corrected to its actual pending-vs-confirmed contract. The original typecheck limitation was subsequently resolved by the technical closure below; its failed evidence is preserved.

## REVIEW_IMPACT

The existing `/wecom-sidebar/customer-sandbox` and `/wecom-sidebar/action-log` visible content changes, along with the root workbench. Before any later release, compare those real entry pages with the submitted review materials, verify empty/new-enterprise and ordinary-member states, and rerun original official entry acceptance. This task did not edit online submitted pages, provider review state/materials, authorization, trusted domains, callback configuration, JS-SDK or DataZone.

GITHUB_CHANGED=false; SERVER_CHANGED=false; WECOM_BACKEND_CHANGED=false; PRODUCTION_DEPLOY_PERMISSION=NONE.

## Related Versions / original context read

- Latest three: `2026-10-22-wecom-unified-identity-v1422.md` (preserve identity and pending official retest), `2026-10-16-reply-fact-fidelity.md` (human confirmation and residual model uncertainty), `2026-10-16-knowledge-relevance-ranking.md` (do not change ranking/provider/knowledge or transmit private records).
- `2026-09-27-customer-operations-minimal-loop-v125.md`: reuse Customer/BattleRecord/drafts, tenant stage/tag constraints, manual transactions; do not create parallel customer/follow-up tables.
- `2026-09-29-today-battle-v130.md`: retain bounded, deterministic, no-AI today selection and existing workbench entry; responsibility filter is the scoped change.
- `2026-09-28-customer-advice-action-cycle-v129.md`: preserve adopted pending action vs confirmed execution semantics and customer next-action fields, no new workflow states.
- `2026-09-23-wecom-sales-p0.md`, relevant original draft/concurrency section: preserve author-scoped proposals, explicit confirmation and transactional deduplication; do not treat retries as fresh events.
- Repository AGENTS and clean-rebuild charter read. This is a local customer-loop extension, not an authentication, CRM or deployment project.



## Local technical closure — 2026-10-22

- UNIQUE_GOAL: 恢复既定依赖，完成完整类型检查和本地生产模式构建，保留客户交接候选供用户验收。
- DEPENDENCY_STATUS: PASS. npm/package-lock v3; package.json dependencies and devDependencies match lock root. The old node_modules junction pointed through marketclaw-knowledge-assets into marketclaw-wecom-install-recovery, whose actual installed tree lacked officeparser/xlsx/fflate/pdfjs-dist and contained Next 16.3.3 instead of the already locked 16.3.8. This was stale/incomplete shared installation, not a manifest/lock mismatch. Moved only this project's junction to ignored .local-customer-test/original-node-modules-link and installed a physical project-local node_modules; shared target untouched.
- Restore command: npm.cmd ci --no-audit --no-fund --prefer-offline --fetch-retries=1 --fetch-timeout=60000 --cache .npm-cache (exit 0). Initial attempt with fetch-retries=0 failed ECONNRESET fetching the locked whatwg-url 5.0.0 npmjs tarball; retry used the same lock and sources. npmjs resolved tarballs and original https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz retained. Restored officeparser 8.1.1, xlsx 0.20.3, fflate 0.8.3, pdfjs-dist 6.2.108, Next 16.3.8 and TypeScript 5.9.3 as locked. No latest-version selection or tool upgrade.
- The freshly installed Prisma client was an ungenerated default stub. First typecheck/build therefore failed with missing generated Prisma model types and cascading implicit-any errors. Ran node node_modules/prisma/build/index.js generate (Prisma 6.12.0, exit 0), using existing schema and the explicitly isolated local DATABASE_URL. Generation does not migrate or write database data. No type suppression or source-code fixes were needed. Failed logs retained as customer-handover-typecheck-before-generate.txt and customer-handover-build-before-generate.txt under docs/acceptance with the date prefix.
- TYPECHECK_STATUS: PASS, node node_modules/typescript/bin/tsc --noEmit --incremental false, exit 0. No existing typecheck script; used installed locked compiler. Evidence: ../acceptance/2026-10-22-customer-handover-technical-typecheck.txt.
- LOCAL_BUILD_STATUS: PASS, npm.cmd run build (existing next build), exit 0, Next 16.3.8 Turbopack; compilation, TypeScript, page generation and route output completed. MARKETCLAW_NEXT_DIST_DIR=.next-customer-production; DATABASE_URL targeted only 127.0.0.1:55447/customer_handover_test; AUTH_MODE=required. No image or deployment. Evidence: ../acceptance/2026-10-22-customer-handover-local-build.txt.
- CHANGED_SCOPE this continuation: this existing version record plus technical typecheck/build logs, retained first-failure logs, and ../acceptance/2026-10-22-customer-handover-restored-preview.json. No business source changes; package.json and package-lock.json are byte-identical to the pre-closure baseline. Next-generated next-env.d.ts and tsconfig.json changes were restored byte-for-byte to their pre-closure baseline. Ignored local dependency installation, generated Prisma client and build caches are runtime assets only. Other uncommitted work preserved.
- DATA_CHANGE this continuation: NONE; no migration, reseed or handover/record write. Login and read checks used the existing isolated fixture.
- LOCAL_PREVIEW: http://127.0.0.1:3214/wecom-sidebar/customer-sandbox?customerId=cmvjez3o5000fufzou0a8913t&context=manual . Restarted npm run dev with restored Next 16.3.8, required auth and isolated database. Administrator and 小李 Chrome windows reopened. This remains a development preview; successful local production build is separate and is not a published release.
- PREVIEW_SMOKE: PASS, real Chrome with unchanged password login; both synthetic administrator and 小李 read customer details, paginated history and assignment API (HTTP 200), and the rendered page shows 小李 as owner. No customer mutations performed. Original full database/browser handover acceptance evidence reused because no business logic changed.
- TECHNICAL_BLOCKER: NONE.
- OWNER_ACCEPTANCE: PENDING / BLOCKED_OWNER_ACCEPTANCE_MISSING; automated checks do not replace the user's usage confirmation.
- WECOM_VALIDATION: Real WeCom client, real provider integration and review replay remain UNVERIFIED; no real WeCom write attempted. Existing review-page impact and later pre-release checks above remain applicable.
- GITHUB_CHANGED=false; SERVER_CHANGED=false; WECOM_BACKEND_CHANGED=false; PRODUCTION_DEPLOY_PERMISSION=NONE.
- Local resources retained for owner acceptance: project-local node_modules, .npm-cache, .next-customer-production, .next-customer-test, isolated PostgreSQL fixture and original junction rollback reference. No shared dependencies or existing resources deleted; no Docker/WSL used. These remain needed for the current candidate, with task-only cleanup after acceptance.

UNIQUE_GOAL=客户交接候选本地技术收口; DEVIATION_VALUE=0; DEVIATION_STATUS=NONE; GOAL_PROGRESS=依赖恢复、完整类型检查、本地生产构建和重启预览检查通过; PROGRESS_DELTA=解除原依赖技术阻塞，无业务代码修改; 已完成=技术收口及可验收候选; BLOCKER=技术NONE，用户验收PENDING; NEXT_SINGLE_ACTION=用户体验本地候选并确认，不进入提交或发布。

## Release authorization continuation

Owner explicitly authorized continuous local → GitHub → server release of this customer handover candidate, superseding the prior local-only/owner-preview stopping condition. Required checks, backup, additive migration and existing Release Gate remain mandatory. Previous status lines describe historical rounds, not current permission. No change to authentication or WeCom review configuration is authorized.

Local login repair: both synthetic users are enabled in the same isolated local enterprise; full email is required. Existing fixture password verified, but prior delivery did not clearly provide the complete email credentials. Only the two local identities/member password hashes and authVersions were reset using the existing hash function. Separate fresh Chrome form logins, customer/history/handover reads and admin-versus-sales permissions passed. No delivered password is recorded. Customer/history/handover data preserved.
