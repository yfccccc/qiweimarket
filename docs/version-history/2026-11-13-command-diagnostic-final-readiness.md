# COMMAND_DIAGNOSTIC_HASH_ONLY_FINAL_READINESS

Date: 2026-11-13 / Asia/Shanghai. Status: LOCAL_CANDIDATE; RELEASE_WINDOW_BLOCKED_CAPACITY.

Objective: finish the existing command GET diagnostic candidate, prepare one diagnostic delivery and rollback, then obtain one real fingerprint only through an authorized normal release. No historical search repeated. The user's explicit current-production no-change instruction remains in force.

Baseline: diagnostic b9573ef1132cbf0f9f8bdb42d98a467099330445 on production 54d0bf8cd7f065847394150aba3ab5ab0df16a4a / v1.4.33. Preserve b9573ef as the immutable parent; do not replace the separate v1.4.35/PR110 changes with this older-base candidate.

## Minimal change and final review

- Remove the two receiver/Suite byte-length fields from the diagnostic type, generator, scalar log allowlist and corresponding test assertions. The user now limits receiver-specific diagnostics to three SHA256 fields and two matching booleans. Existing correlation/status/timing metadata remains unchanged.
- Precisely name the existing encoding behavior: hashes cover the decoded UTF-8 string used in comparison, not arbitrary invalid UTF-8 raw bytes. No trimming or normalization.
- Add explicit rejection checks for injected legacy length fields in the existing logger test. No new tests unrelated to the change.
- Signature verification, AES decoder, strict command GET receiver comparison, command POST and events routing remain unchanged. Suite match returns exact echo200; Corp/unknown/empty stay403; absent Suite stays503 without fallback. Diagnostics only follow successful signature/decode and receiver rejection; no diagnostic response body fields.
- Configured Corp absence yields a null digest and false match, not an exclusion of the known provider identity. Compare the known provider digest offline; do not add/change production Corp configuration for diagnostics.
- The previously established POST verifier fallback when Suite is absent is inherited and untouched. This candidate is not a blanket POST hardening release. No actual receiver, credentials, echostr, query or message body is logged.

## Verification

12/12 affected diagnostic tests pass, including Suite/Corp/unknown, missing Suite, bad signature/ciphertext and extra-field injection. Callback protocol acceptance passes, including 16 paired GET scenarios and unchanged POST contract scenarios. These are synthetic local tests, not Tencent acceptance. Previous unaffected notification/runtime results remain applicable; do not repeat them. Scoped adapter/logger typecheck is recorded with the final package.

Fresh read-only host check at 2026-11-13T15:45:47Z: capacityGate=FAIL, freeKB=12907932, usage=90%, normal limits freeKB>=36700160 and usage<=70%. Candidate slot is now empty; the old occupied-slot blocker is no longer current. Active v1.4.33 /54d0bf8c and Caddy are healthy, app restartCount=0, public health200. Active rollback image exists. Active/candidate wrapper and runtime hashes are preserved in the local readiness record. No database queries, remote writes, upload, build, restart, cleanup, expansion, bypass or validation clicks.

## Delivery and stopping condition

Prepare a checksum-bound source bundle/patch, exact file list, safe offline fingerprint classifier and release/rollback runbook in the existing local acceptance area. It is not an OCI image or a claim of CI/Release Gate approval. No new image, official tag, push or deployment is justified while the first normal production gate fails. Cloud delivery and fixed-image approval remain future workflow stages, not implicitly granted by this local preparation.

Use the existing formal release path only. A future window must pin the reviewed commit/image, preserve current Suite/config, create and verify the runner's rollback snapshot, and retain the current production image. Collect one new real command result within a bounded window, retain only scalar hashes/matches, then use the verified rollback path to remove temporary diagnostics. No data rollback is needed or authorized for this code-only change. Failure or unknown fingerprint never authorizes whitelisting or key changes.

Current first blocker: normal host capacity. Production unchanged; actual receiver UNKNOWN; owner acceptance and real callback success are not claimed. Full release completion remains blocked, while local preparation is complete when package checks pass.

## Related Versions / context reused

- COMMAND_RECEIVER_SHA256_DIAGNOSTIC_LOCAL (2026-11-13-command-receiver-diagnostic.md): exact candidate, existing tests and no-raw-value contract; this successor tightens the log fields only.
- 2026-11-13 command identity deep audit: existing ten-record identity review, immutable source review, POST conditional gap and UTF-8 limits are reused without a new history search.
- Previously read recent records 2026-11-10-conversation-write-authorization, 2026-11-09-unified-customer-release and 2026-11-09-customer-operations-github-delivery: preserve accepted authorization/business baseline; no unrelated changes or release approval carryover. User explicitly requested no repeated retrieval.

DATABASE_CHANGE=NONE. CHANGE_SCOPE=two diagnostic libraries, two existing test files, this record and index. No dependencies, permissions, customer data, configuration, deployment scripts or release gates changed.
