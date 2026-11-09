# CUSTOMER_OPERATIONS_EXPORT_V1_LOCAL

- Date / author: 2026-11-09 / Codex.
- Status: LOCAL_SYNTHETIC_ACCEPTANCE_PASS_OWNER_REVIEW_PENDING. Database 7/7 groups, browser 6/6 groups, identity/fact 7/7 tests, customer-operation and advice-cycle contracts, lint, no-emit TypeScript, webpack build and diff check PASS. No push, merge or deployment.
- Issue: https://github.com/yinuocheng123-cloud/qiweimarket/issues/103
- Baseline: verified remote main `6ffa8784c3cc6c8c6d4f715a99d0d95a4e0191b4`.
- Branch: `codex/customer-operations-export-v1`, independent managed worktree `customer-operations-v1/marketclaw-core`. Original maintenance branch, index and historical changes remain intact. PR102 is not included, altered, merged or deployed.

## Objective and scope

An administrator can identify customer-operation omissions, inspect the complete customer list and team activity, and query/export official followups. A sales employee sees personal customer tasks and can export currently owned customers. Existing customer profiles and the human-confirmed followup transaction remain the execution path.

The admin landing page now prioritizes seven metrics and actionable customers. Existing management links remain secondary; phone navigation collapses by default. Metric, owner, stage, name, planned-date and status filters use the same server-side scope as pagination. Unassigned customers appear first, then assigned customers in due-time order. The sales workbench uses the personal dashboard. Enterprise records and single-customer history offer actual XLSX downloads for all matching records, independent of the twenty-row page.

## Data and security contracts

- No schema, migration, dependency, AI, WeCom authorization, employee-binding, production or DataZone change.
- Reuse Customer, User, BattleRecord, SalesFollowupDraft, ArsenalItem and AccountAuditEvent.
- Calendar days use UTC+8 with inclusive start and exclusive next-day end. Due means a plan today; overdue means a plan before today's start. Stale means a valid record exists but none within the last 168 hours. No valid records means never followed up, even if an old customer summary timestamp is populated.
- Full database aggregations replace sampled/top-ten figures for this dashboard. Each metric counts distinct customers by customer rows; actual team contact counts distinct customer/record-author pairs, not current owner credit. A legacy record without author ID is not assigned an invented author.
- Formal history excludes generated/copied analysis-session proposals, explicitly marked simulation/diagnostic records and linked unconfirmed drafts. A draft by itself never creates dashboard activity. Existing structured followup fields are parsed defensively; absent fields stay blank in exports.
- All report queries derive enterprise identity server-side. Administrator access and platform impersonation retain existing identity checks. Sales tasks/exports require current ownership; legacy same-enterprise shared history reading is preserved.
- The export cap is 5,000 records and 16MiB text, with explicit errors before constructing an oversized workbook. Excel's cell-length limit also fails explicitly rather than truncating content. Formula-like strings are quoted and written as text; filenames are fixed/generated and never derive from user input. Audit records retain actor, enterprise, filter presence/date bounds, row count, byte count and file hash, not customer communication or credentials. A failed audit prevents download.

## Acceptance evidence and failures addressed

`docs/acceptance/2026-11-09-customer-operations/` holds isolated PostgreSQL and real Next/React browser results, phone/desktop screenshots and four real XLSX samples. Fixture enterprise names are visibly synthetic; this is not real customer or production acceptance.

Database cases exercise 112 visible customers (106 due, exceeding the prior 100-row limit), seven metrics, midnight and seven-day boundaries, complete paging, name/owner/stage/date filtering, tenant/owner denial, legacy fields, twenty-five-record exports, empty data, formula/special-character handling and actual manual-followup transactions. Browser cases use real password login, actual pages/API/database and real downloads at 390px and 1280px, including human form submission and subsequent metric changes. Existing customer-operation, advice-cycle, followup fact and identity/session regressions are reused and checked.

Observed failures and fixes: the fixture initially attempted an invalid pending-draft/record link, which the existing database constraint correctly rejected; the test now asserts rejection. Phone layout initially inherited an oversized grid minimum from the team table; bounded the report width. The old mobile management navigation consumed the first screen; it now collapses. A browser test initially tried typing on the customer profile tab; it now follows the existing followup tab, without changing business routing. Final visual review also corrected due ordering across owners and actual executor attribution.

## Boundaries, review and rollback

Local technical and synthetic business-flow acceptance do not replace the owner's product acceptance. Stop before push, merge, official versions or deployment. Keep the local synthetic preview only for owner review; stop its own Next process, browser and database when review ends. No shared dependency tree or historical worktree is removed. Reverting only this independent branch's changes restores previous UI/read behavior; there are no schema or production data changes to roll back. Export audit events are append-only records of downloads and must not be rewritten as customer activity.

## Related Versions / originals read

- `2026-11-09-wecom-unified-entry-v1`: latest original; owner-accepted PR102 remains independent and Draft. Do not copy its CI candidate work into this feature.
- `2026-11-07-admin-phone-handoff`: recent original; keep isolated phone/desktop authentication boundaries and do not generate identity challenges.
- `2026-11-07-admin-identity-recovery`: recent original; identity verification does not authorize account, binding or permission changes.
- `2026-10-22-customer-handover-local`: direct data/history predecessor; preserve original author snapshots, existing shared customer history and customer ownership as responsibility. New sales export scope is explicitly limited without rewriting historical access.
- `2026-09-29-today-battle-v130`: direct task-list predecessor; reuse chronological priority, never present its 100 candidates/top ten as enterprise totals.
- `2026-09-27-customer-operations-minimal-loop-v125`: direct formal-write predecessor; reuse the existing manual BattleRecord/customer-plan transaction rather than build a second recorder.

All above originals were actually read (the recent identity/entry originals were already read in this chat). They determined the narrow UI/query/export scope and the reuse of formal writes and authentication. No release authority carries forward.
