# MarketClaw Commercial Readiness Audit V1

## Scope and baseline

- Repository: `yinuocheng123-cloud/qiweimarket`
- Product baseline: Draft PR #15, commit `c9328264ce76f755ee4062f82e22b3d91886ed89`
- Audit environment: disposable loopback PostgreSQL and local browser sessions only
- Production, production data, real WeCom configuration, and Skywood were not accessed.

## Version context used

The repository contained one original version record, `VERSION_CONTEXT_GOVERNANCE_V1`; fewer than three records existed, so `HISTORY_GAP_DECLARED=true`. Direct source, Git history, the RC11 release notes, Human UI Phase 1 reports, and PR #15 metadata were used to cross-check the missing history. No historical conclusion was invented.

## Findings and disposition

| ID | Severity | Finding | Disposition | Evidence |
| --- | --- | --- | --- | --- |
| CR-P0-01 | P0 | Two synchronous clicks could enter `saveRecord()` before React applied `busy`, creating duplicate BattleRecord requests. | Fixed with an immediate ref-based single-flight guard and disabled state. | Deep browser test dispatches two clicks and observes exactly one request. |
| CR-P0-02 | P0 | BusinessPack Studio Candidate/Arena commands could load a synthetic pilot fixture from a production-reachable service. | Fixed fail-closed: fixture-backed commands are available only with non-production test auth and reject before project/database access otherwise. | Commercial readiness contract and anti-overfitting tests pass. |
| CR-P1-01 | P1 | Admin resource create/update errors could fail silently; load failure had no recovery action. | Fixed with response checking, human-readable error status, busy guards, and explicit reload. | Typecheck, build, role tests, and UI browser suite pass. |
| CR-P1-02 | P1 | Deep browser acceptance depended on `networkidle` and multiple pre-RC11 auto-fallback/UI selectors. | Fixed with `domcontentloaded` plus functional selectors and RC11 safe-empty/mismatch assertions. | Deep browser acceptance passes with zero console errors. |
| CR-P1-03 | P1 | Auth acceptance could finish assertions but leave its Next child alive when Windows `taskkill` was denied. | Fixed with a targeted child-process SIGKILL fallback and stream cleanup. | Auth mode acceptance exits cleanly with status 0. |
| CR-P2-01 | P2 | Admin resource inventory is long and would benefit from search/collapsible groups. | Backlog; all operations remain reachable and this does not block a small controlled pilot. | Visual review of 1440px admin evidence. |
| CR-P2-02 | P2 | Personal profile self-service and a separate end-user LLM configuration page are not exposed. | Backlog; current admin AI status is explicit and no dead navigation entry is shown. | Route and navigation audit. |
| CR-P2-03 | P2 | Browser screenshot tooling can trigger React hydration warnings when the automation runtime injects caret styling. | Backlog for evidence tooling; production build and the deep browser suite report no application console errors. | UI Phase 1 run output and deep browser report. |

## Security and product boundaries

- Authentication and role matrix: ADMIN and SALES independent login pass; SALES receives an explicit admin denial; invalid password, invalid role, invalid enterprise, and plaintext password storage are rejected.
- Tenant isolation: the locked RC11 31-case matrix remains 31/31 PASS; current focused local tenant suites also pass with zero leakage, zero attack residue, and database composite constraints rejecting cross-tenant mutations.
- Manual sending: the channel endpoint creates a draft only; no automatic send is enabled or called. Saving a BattleRecord continues to require an explicit post-human-send action.
- WeCom: synthetic signature, AES, ReceiveId, negative cases, oversize/malformed input, duplicate idempotency, and redaction pass. Real administrator authorization, real callback receipt, and real-customer sending remain `EXTERNAL_VERIFICATION_PENDING`.
- Secrets: high-confidence PAT, private-key, and AWS-key scan count is zero.

## Automated evidence

- 41 non-external repository suites passed (7 initial suites, auth-mode, and 33 remaining suites).
- Deep product browser acceptance passed, including all four modules, customer switching, safe context rejection, stale response rejection, mobile/desktop layout, and duplicate-save suppression.
- UI Phase 1 browser acceptance passed 19/19.
- Lint, TypeScript, Prisma validation, production build, and npm audit passed; npm reported zero vulnerabilities.
- RC11 application API, schema, migration, permission, tenant semantics, AI generation, and WeCom sending behavior were not weakened.

## Rollback

This branch is local only. Roll back all commercial-readiness changes by returning to baseline commit `c9328264ce76f755ee4062f82e22b3d91886ed89`; no database migration or external state change is involved.

