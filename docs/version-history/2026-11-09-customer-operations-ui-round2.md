# CUSTOMER_OPERATIONS_UI_ROUND2

2026-11-09 / Codex / LOCAL_SYNTHETIC_UI_ACCEPTANCE_PASS_OWNER_REVIEW_PENDING.
Baseline: current codex/customer-operations-export-v1 worktree, preserving the existing Issue103 implementation and password-free local preview. Owner explicitly approved the second UI plan and direct current-branch implementation; no release approval.

## Scope and implementation
- CustomerDashboard / FollowupRecords and their shared stylesheet: compact administrator-only headings/metrics, native details/summary rows retaining full data, list-top existing pagination, team anchor and return-to-list drilldown. Sales keeps its existing presentation.
- AdminShell/admin.css: rename navigation to 驾驶舱; compact identity/session/content spacing only on /admin and /admin/followup-records. Other admin pages untouched.
- Existing lib/customer-report-display.ts REPORT_PAGE_SIZE changes20to10. This shared constant also controls existing report consumers; routes, parameter/response schema, queries, statistics, authorization and export-all logic unchanged. EXPORT_LIMIT stays5000.
- Existing preview launcher heading and two affected test expectations updated; new read-only focused browser acceptance script covers both pages on the existing synthetic preview. No dependency/auth/login/WeCom/provider/production configuration change.
- DATABASE_CHANGE=NONE. Customer and BattleRecord rows unchanged; downloading Excel appends only its normal pre-existing audit events.

## Verification and evidence
8groups PASS in real Edge: five viewport widths (320/390/768/1024/1440), desktop/mobile seven-metric drilldowns, filters and empty state, pagination, keyboard disclosure, team anchor/person drilldown, full record content and actual XLSX.25filtered records export completely from page2 with10per page, final page5; exported rows match the previously validated workbook exactly.207business/API/schema file hashes unchanged;342customers/107records full-row hash identical before/after; zero page errors. Sales admin-query and unowned-export denial checked. TypeScript no-emit/no-incremental PASS, existing indexed-source scope-guard PASS, diff check PASS. No full rebuild or duplicate business seed.

Evidence and readable report: ../acceptance/2026-11-09-customer-operations/ui-round2/README.md and results.json/scope-check.json, desktop/mobile screenshots, additional-width screenshots, two actual XLSX downloads. One test-only selector failure (wrapped select label exact match) was repaired using its existing name attribute; completed groups reused and remaining checks passed. failure.png retained for that original observation.

## Related Versions / originals read and effects
- 2026-11-09-customer-operations-test-login: most recent original, read in this round; preserve existing local AUTH_MODE=test sessions and synthetic aliases, do not reintroduce passwords.
- 2026-11-09-customer-operations-export-v1: second recent original, read in this round; preserve all fields, aggregation, formal-history eligibility, permissions, export-all scope and existing pagination.
- 2026-11-07-admin-phone-handoff: third recent distinct original, already read earlier in this same chat; production/phone identity boundaries and release authority remain unchanged.
No additional historical implementation is needed because query/auth/export code remains hash-identical. No earlier approval is reused as release approval.

## Outcome, rollback and retention
Owner UI acceptance remains pending; stop after the requested local implementation/evidence. No push, merge, tag or production deployment. Scope rollback uses the existing current-branch history plus the small ignored .local-customer-test/ui-round2-before.json containing only this round's UI/config originals; no complete worktree copy. Keep the existing3217preview and synthetic database for review; headless test browser closed. Keep unique screenshots/results/downloads; no new Docker/WSL/dependencies/build assets. Restore only scoped files if requested, retaining prior Issue103 and login changes.
