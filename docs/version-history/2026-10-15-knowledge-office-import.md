# Office knowledge import — proposed v1.4.20 local candidate

## Release preparation update — owner accepted 2026-10-15

- ACCEPTANCE_STATUS=APPROVED for b62768aa2c065b3106199e86103cdb07442bb209 and its eight formats/limitations. This supersedes the earlier pending owner acceptance below. Final production deployment approval remains absent.
- CHANGE_SCOPE since accepted candidate: only existing CI/release-gate version values, exact v1.4.20 scope profile and its corresponding test, this record/index. Runtime, dependencies, database, security guards and DataZone remain identical. DATABASE_CHANGE=NONE. Reuse existing local acceptance; only new binding validation and existing mandatory cloud checks are run.
- English PDF blocked reply: existing fast runtime throws the safe unavailable error; sales API returns HTTP503 with a safe unavailable message; smart-reply-panel shows an alert, retains existing replies and never sends automatically. Original filter unchanged.
- Rollback target: v1.4.19/a9abb5229a4c05a76bcc709789df770761217877, registry digest sha256:3ea92cc7cba213f8fddf2608c4b25af3aceec754e9be0590bf191301fe8ba4e8. Current read-only artifact/runtime confirmation and cloud/image results are retained outside immutable source in release-artifacts. No production stages are authorized in this round.
- First cloud gate stopped at the existing historical three-security-pin dependency allowlist. v1.4.20 now binds the entire package manifest/lock to the accepted immutable application commit; all existing negative mutations and native security-pin checks remain. This is necessary release binding only, no dependency or runtime change. Prior cloud build/typecheck/security/tenant jobs passed; final-SHA mandatory cloud checks still required.

- Date/author: 2026-10-15 / Codex. Baseline: production v1.4.19, a9abb5229a4c05a76bcc709789df770761217877. Status: LOCAL_CORE_ACCEPTANCE_PASS; owner acceptance/release approval pending. No version tag, push, CI, image build or deployment performed.
- UNIQUE_GOAL: office documents enter the existing tenant knowledge library through parse → preview → explicit confirmation, and are usable by existing AI replies. DataZone work is paused.

## Root cause and bounded change

The old upload accepted only UTF-8 TXT/MD, maximum 256KB, and immediately created an imported KnowledgeSource. There was no Office/PDF extraction or pre-import preview. Existing line-based retrieval detached table values from their headers.

CHANGE_SCOPE:
- app/api/admin/knowledge/route.ts: same admin/tenant identity and creation transaction, bounded multipart reading, preview without writes, explicit confirmation with re-parsed content hash. GET/PATCH/DELETE behavior retained.
- lib/knowledge/document-import.ts and pdf-text.ts: DOCX headings/paragraphs/tables, XLS/XLSX/CSV sheets/cell positions/first-row labels, PDF text/local CMaps/aligned tables, PPTX slide text/tables. ZIP expansion, PDF worker memory/time and extracted-text limits; no OCR, network document fetch or document JavaScript execution.
- lib/knowledge/knowledge-mvp.ts: new format labels and table/header context only for new document types. Old text/FAQ retrieval unchanged. Explicit spreadsheet header units are carried into each numeric row; no arbitrary unit inference.
- Existing new-knowledge page, upload panel and knowledge document labels: preview/confirm and accurate format/error guidance. No new knowledge entry or storage system.
- package.json/package-lock.json/next.config.mjs: exact officeparser 8.1.1, SheetJS CE 0.20.3, fflate 0.8.3, PDF.js 6.2.108 and server external resolution. Existing dependency versions unchanged. officeparser includes an OCR dependency, but OCR is disabled and no OCR engine/model is invoked/downloaded by this feature.
- Only related tests, synthetic fixtures, acceptance evidence and this record/index. .gitignore excludes parser-only local verification dependencies; .gitattributes preserves PDF fixture bytes without newline conversion.
- DATABASE_CHANGE=NONE. No migration, production data/configuration/credentials, login, tenant binding, model prompt/guard, DataZone, deployment or shared infrastructure changes. Existing lifecycle, content hash, edit/disable and tenant audit mechanisms retained.

## Acceptance and observed corrections

- 31 real local HTTP/PostgreSQL checks pass: eight formats plus Chinese PDF preview without writes, confirm/persist, duplicate rejection, modified hash rejection, Word table, multi-sheet XLS/XLSX, PDF text/table, PPTX table, encrypted/scanned failures, forged tenant, cross-tenant edit denial, sales denial, pending/disabled exclusion, existing content hash preservation.
- 15 targeted parser/FAQ/model-input regression tests pass; original knowledge MVP and knowledge assets suites pass; TypeScript noEmit passes. No full release gate or official build run.
- Actual browser: existing /admin/knowledge/new, DOCX file chooser → parsed table → confirm → existing list, with local database record verified. XLSX preview includes both sheets/coordinates/units; duplicate confirm shows error. Chinese PDF preview shows real Chinese text. Evidence: ../acceptance/office-import-preview.png. No mocked browser responses.
- Existing analyzeCustomer + local imported PostgreSQL sources + real configured Ark model: DOCX answer 17 working days; XLSX Hangzhou transport 4 days; Chinese PDF warranty 24 months. Sources cited, three reply lengths present, nothing sent. ../acceptance/office-import-model-results.json preserves failed attempts and successful results; no credentials recorded.
- PDF corrections: default officeparser PDF path lost column relationships and omitted a Chinese CID-font sample. Reused its exact PDF.js dependency with explicit local CMaps and isolated bounded text extraction. Verified through actual Next HTTP, not only a standalone parser. Webpack rewrote dynamic createRequire to undefined; use the existing deployment's direct node_modules dependency location instead, verified in real Next dev.
- Initial Excel model result was rejected because header unit and numeric cell were separate. Parsing now carries only explicitly named header units (e.g. 天数 → 4天), preserving raw cell value. Real model passed after reimport. Existing guards were not weakened.
- English PDF text/table extraction and retrieval pass, but an English model answer containing "need" triggered the pre-existing internal-metadata filter. This remains a known model-response limitation; Chinese PDF core acceptance passes. Do not claim all-language AI acceptance.

## Limits and owner acceptance

- Direct parsing: DOCX, XLS, XLSX, CSV, PDF, PPTX, TXT, MD. Legacy DOC/PPT deliberately reject with an explicit conversion instruction to DOCX/PPTX; they are not advertised as successfully parsed. No legacy conversion engine added.
- File maximum 10MB; extracted text maximum 256KB; spreadsheet used range ≤50,000 cells/50 sheets; PDF ≤200 pages/20 seconds/256MB worker heap. Oversized or incomplete extraction rejects rather than silently truncating.
- Scanned/image-only, encrypted, corrupt, unsupported rotated PDF and unreadable content reject. Images/chart contents are not knowledge. Complex layout/merged cells require preview review. Not an OCR solution or universal layout guarantee.
- Real synthetic samples demonstrate the requested core loop; owner acceptance with their representative business documents remains pending (`BLOCKED_OWNER_ACCEPTANCE_MISSING`). No production rollout approval inferred.

## Release and recovery proposal

- Proposed release: v1.4.20, this local candidate only; no official release/version binding changed yet. Required approval concerns the scoped knowledge upload/parser/UI/dependency changes above, not DataZone or infrastructure.
- Before any future release, use the existing fixed-commit review/required checks/build-once/deploy process under explicit approval. Production-image packaging and production acceptance are not claimed by local dev tests.
- Rollback basis: v1.4.19 application artifact remains the production baseline. There is no migration; imported knowledge remains normalized text in existing columns. Rollback disables the new upload/preview capability and loses new table-aware retrieval behavior, but does not delete knowledge or require a database rollback. Confirm actual backup/fixed rollback artifact through the existing release mechanism only when publication is approved.
- Temporary resources: one necessary source worktree isolates existing dirty work; original dependencies reused through junctions, only new parser dependencies installed locally. Local PostgreSQL at 127.0.0.1:55439 and Next at 127.0.0.1:3219 are task-only and stopped after acceptance; temporary database/build cache and dependency runtime removed after evidence/commit retention. No Docker/WSL started.

## Related Versions actually read

- 2026-10-15-v1419-release.md: fixed current source baseline; unrelated authorization/release behavior untouched.
- 2026-10-14-test-authorization-contract-fix.md: v1.4.18 identity/callback restrictions; no authorization logic changes.
- 2026-10-14-datazone-runtime-v1417.md: existing single knowledge source/revision lifecycle; no second source or DataZone operation.
- 2026-09-15-enterprise-knowledge-mvp-v1.md: reuse normalized text, SHA-256 identity, tenant predicate, citations and original storage.
- 2026-09-27-enterprise-knowledge-assets-v1.md: reuse existing admin entry, categories, edit/disable and platform actor audit. No schema changes.
