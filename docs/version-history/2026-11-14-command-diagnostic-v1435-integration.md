# Command GET diagnostic integration on v1.4.35

Status: LOCAL_SOURCE_PATCH_ONLY_NOT_DEPLOYABLE. No production access, configuration change, deployment, restart, GitHub push, tag or image build in this integration step.

## Exact inputs and scope

- Base: v1.4.35, c7ab2a7e0f0ce44192aa7549e40e4140012195f1.
- Reused diagnostic: a6e5f51f10844e1a0be967d45d7a632dc1155d8a, originally based on production v1.4.33 / 54d0bf8cd7f065847394150aba3ab5ab0df16a4a.
- Uploaded source ZIP SHA256: 935ab131ab17aa6ea99ac79554685c1307d60008e391ede55d549467fbe89dd3. All seven asset hashes/sizes and all eight restored file hashes match its manifest. Bundle advertises the expected head; full bundle history verification requires its production prerequisite in the original repository and was not claimed here.
- Use the exact original command route, hash-only logger, twelve diagnostic tests and dated diagnostic history. Preserve v1.4.35 events and DataZone handling.
- Resolve the second-argument conflict: v1.4.35 accepts instruction/data strings; a6e5f51 accepts {command:true}. The adapter now accepts either existing form and normalizes it before the existing checks. Only explicit command GET requires SuiteID and emits five hash/match diagnostic fields after valid signature/decryption and receiver rejection.
- Integrate the existing diagnostic field allowlist assertion into the v1.4.35 protocol suite. No new callback protocol, database schema, dependency, workflow or infrastructure.

## Verification of the new combination only

- Original diagnostic tests plus v1.4.35 DataZone receiver tests on combined code: 17/17 PASS.
- Combined callback protocol acceptance: PASS, including sixteen paired GET diagnostic cases, six data identity adapter checks and four data identity route checks.
- Strict no-emit TypeScript for adapter/logger: PASS. Test tools use TypeScript 5.9.3 and @types/node 20.19.43 from the base lockfile, installed only in temporary tooling, not project dependencies.
- Byte comparison: v1.4.35 AES/timing-safe comparison, signature/body helpers, POST verifier, command POST handler, events route and DataZone notification handler unchanged. Original diagnostic command route/logger/test unchanged.
- These are synthetic local tests with mocked persistence/provider boundaries. They do not prove Tencent callback success, live response latency, database performance, deployed model output, or phone display. Earlier standalone SDK comparison and old candidate tests were not rerun.
- Complete repository build, project-wide typecheck, new CI/Release Gate and immutable image: NOT_RUN. v1.4.35 cloud passes do not certify this new patch.

## Remaining boundaries

Command GET returns the decrypted echo unchanged with 200 text/plain; POST retains the existing success contract. CorpID/unknown command GET receivers remain rejected; missing SuiteID returns 503. Neither ciphertext nor raw identity is logged or returned by diagnostics. The inherited POST fallback when SuiteID is absent is unchanged; this patch is not a complete POST identity repair. The production SuiteID is reported configured, so that fallback is not evidence for the observed receiver403 cause.

The first production gate remains normal capacity (latest supplied snapshot, 2026-11-13 23:45:47 CST: 12907932 KiB free, 90% used; not a fresh measurement). Do not use any capacity exception or historical approval. Do not deploy the original production-based bundle over v1.4.35. A subsequent release requires the exact integrated commit, its own passing checks and immutable artifact, normal capacity PASS, current version/backup/rollback checks and explicit production authorization.

Real receiver fingerprint and all seven live acceptance steps remain unverified. Known change_auth synchronous API/DB latency concerns are not fixed or measured by this patch. The real conversation flow's reviewed model contract has one recommended_reply (30–150 characters); Python validates exactly five fields and the app projects one reply. Three lengths in the manual path cannot substitute. Changing that reviewed program/model output contract is separate from this command diagnostic patch and has not been submitted or published.

The sole operational Master on the original Windows workspace is not edited from this source subset. Record this integration there when applying it in the original repository; do not create a second Master or reinterpret this file as release permission.

## Original repository integration completion — 2026-11-14

Status: LOCAL_FULL_TYPES_AND_BUILD_PASS; no push, official release or deployment.

Applied the owner-supplied integration ZIP (SHA256 dc90048206c6c701730597285d54b2869cc4ea55a4d555e4309d55c8f30309ed) in the managed independent v1435-command-integration worktree from exact c7ab2a7e0f0ce44192aa7549e40e4140012195f1. The original a6e5f51 checkout and all three stashes are retained. Seven attachment hashes and twelve baseline blobs matched. git apply --check passed before application; git diff --check passed. Initial application was denied by the new worktree's sandbox boundary without changing files; the same checked patch was applied successfully with scoped filesystem permission.

All nine applied paths matched the manifest after Git LF normalization (Windows checkout uses CRLF). Fifteen additional source comparisons confirmed AES, signature helpers, POST verifier/handler, events and DataZone code retain their exact baseline implementation, and diagnostic route/logger/test retain a6e5f51. No application or test code was changed after applying the package. Only this record and its index description were supplemented with actual repository results.

Reused the supplied 17/17 synthetic combined tests, protocol checks (16 paired GET, six data identity adapter and four route checks), and scoped type evidence; no duplicate test execution. Full project tsc --noEmit --incremental false: exit 0. Full next build --webpack: exit 0, including generated route types and prerendering. Node 24.14.1, Next 16.4.3, TypeScript 5.9.3. Existing PR110 dependencies were linked without installation/copy; lockfile and generated Prisma model matched this baseline. The maintenance dependency tree was rejected because its generated Prisma model included a different candidate's model. Shared dependencies were not regenerated or modified.

Build used a nonfunctional synthetic loopback database URL, disabled the notification worker and telemetry, and started no server/database/container. No production configuration or credentials were read or changed. Local build is verification only, not a release artifact; no official version/tag/digest is assigned. Temporary build output and the dependency junction remain only for candidate review until integration/supersession, then archive this worktree through the managed lifecycle.

Evidence: C:/Users/Administrator/Documents/New project 14/docs/acceptance/2026-11-14-v1435-command-integration/ (package, before/applied-files/preservation-audit/final JSON, typecheck.log and build.log). The local commit identity is recorded in final.json and the sole maintenance Master to avoid a self-referential commit hash.

### Related Versions / originals consulted for this integration

- 2026-11-10-conversation-write-authorization (recent 1): preserve conversation write authorization; no unrelated security/business edits.
- 2026-11-09-unified-customer-release (recent 2): preserve accepted combined application and separate local/production evidence.
- 2026-11-09-customer-operations-github-delivery (recent 3): retain accepted customer operations; old approvals do not authorize this candidate's push/release.
- 2026-11-13-command-receiver-diagnostic and 2026-11-13-command-diagnostic-final-readiness: package originals read; reuse the implemented diagnostics and five-field boundary, not the superseded length fields.
- 2026-11-05-wecom-callback-observation and relevant original sections of 2026-10-28-wecom-callback-ack-recovery: preserve correlation/redaction and POST durable ACK behavior; local checks cannot substitute for Tencent acceptance.

CHANGE_SCOPE: three runtime files, two test files, three dated version records and index. DATABASE_CHANGE=NONE; no dependency, permissions, customer data, production configuration, URL, key, model contract or deployment-workflow change. No refactor.

Local rollback: retain this independent candidate and return to the exact base for comparison; do not reset the original diagnostic worktree or shared stashes. Production rollback is unnecessary because production was untouched. Stop after local integration and Master update. Future cloud CI/Release Gate require a separately authorized delivery stage; production additionally requires normal capacity PASS, immutable target/rollback verification and exact-target release approval. Actual receiver remains unknown; Tencent and phone acceptance remain unverified.
