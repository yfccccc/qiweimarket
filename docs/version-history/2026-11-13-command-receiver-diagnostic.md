# COMMAND_RECEIVER_SHA256_DIAGNOSTIC_LOCAL

2026-11-13 / Asia/Shanghai / Codex. Status: LOCAL_TEST_PASS_NOT_DEPLOYED.

Source: PR108 comment 6855052875. Objective: prepare hash-only evidence for the next command GET receiver mismatch, without waiting for Tencent support. Baseline is production v1.4.33 / 54d0bf8cd7f065847394150aba3ab5ab0df16a4a. This is an isolated diagnostic candidate, not a replacement for the v1.4.35 release artifact or a production approval.

## Change scope

- `lib/wecom/callback-service-adapter.ts`: an explicit command GET option requires a configured SuiteID (no CorpID/RECEIVE_ID fallback when missing). Only after valid signature, successful AES decoding and receiver mismatch, return full SHA256 fingerprints of the exact receiver string UTF-8 bytes, expected SuiteID and configured WECOM_CORP_ID (null if absent). Lengths are UTF-8 byte counts. CorpID equality is diagnostic only; the response remains 403. No trimming or normalization.
- `app/api/wecom/command/route.ts`: opt into command diagnostics and pass only the typed hash record to the existing logger. Responses contain no diagnostic hashes; the same server-generated correlation ID links response and log.
- `lib/wecom/callback-observability.ts`: add the seven explicitly projected, runtime-validated scalar fields only for command GET INVALID_RECEIVER/403. Reject raw values, object coercion and wrong-route/wrong-phase context.
- `scripts/wecom-command-receiver-diagnostic.test.js`: 12 focused cases, including SuiteID, CorpID, unknown/empty/Unicode receiver, missing SuiteID and CorpID, bad signature/ciphertext, response correlation, no raw payload logging and logger injection.
- `scripts/wecom-callback-protocol-acceptance.js`: extend exact log-key assertion only for command receiver rejection. All other route/phase assertions remain exact.
- This record and version index. DATABASE_CHANGE=NONE. No permissions, user data, dependencies, production configuration or release workflow changes. No incidental refactor.

## Verification and limits

12/12 new tests PASS; existing callback protocol acceptance PASS including 16 paired GET diagnostic scenarios; notification/runtime regression 26/26 PASS. Strict TypeScript no-emit for adapter/logger PASS. Byte comparison against the baseline confirms decryption, signature routines, command POST, POST verifier and events route unchanged.

The first protocol regression run failed because its old exact key assertion excluded the new requested fields. Only the command receiver expected-key list was updated; rerun passed. These are local synthetic route/adapter tests using native Request/Response and existing dependency doubles, not a deployed Next server, Tencent verification, real provider latency measurement or owner acceptance. Full build/DB/Docker were not started. Existing dependencies were reused via NODE_PATH without copying or installing.

Live provider UI showed one MarketClaw in the current app-development list; detail SuiteID matched the historical official identity, and `/api/wecom/command` appeared under that same application. The installation-test link did not produce a verifiable new view; formal published-version inspection then hit repeated browser timeouts. No current identity screenshot was captured. This supports the current detail binding, not a complete exclusion of all formal/test/historical application mix-ups. No verification button or settings save was invoked.

Fresh read-only production audit: active runtime/container/candidate SuiteID matches, single effective source, app healthy with zero restarts, v1.4.33 unchanged. Of 19 SuiteID-bearing files within MarketClaw release-runner/release-artifacts, 17 match; the two nonmatches are source `.env.example` files outside the effective pointer chain, not evidence of another active Suite. No other projects were inspected.

Security deviation: the browser's initial automatic detail output exposed credential fields in the tool transcript. Values were not copied into code, tests, evidence files or Master; all later output used a field allowlist. No credential rotation was attempted. This must not be reported as a zero-deviation run.

Evidence: `C:/Users/Administrator/Documents/New project 14/docs/acceptance/2026-11-13-command-receiver-diagnostic/{local-validation.json,configuration-audit.json,provider-console-observation.json}`. The sole operational Master remains `C:/Users/Administrator/Documents/New project 14/marketclaw-pr91-maintenance/marketclaw_master.md`; the inherited copy in this worktree is not maintained.

## Related Versions / originals read before editing

- 2026-11-10-conversation-write-authorization (latest 1): preserve tenant/conversation authorization; no business writes or security rollback.
- 2026-11-09-unified-customer-release (latest 2): preserve accepted combined baseline; old capacity exceptions do not apply to this candidate.
- 2026-11-09-customer-operations-github-delivery (latest 3): keep customer operations and accepted UI outside this scope.
- 2026-11-05-wecom-callback-observation: reuse existing fixed-field logger and correlation ID; synthetic tests must not stand in for official callbacks.
- 2026-10-28-wecom-callback-ack-recovery: preserve durable POST ACK/recovery and strict receiver checking; historical generic receiver fallback explains the missing-SuiteID test.
- 2026-11-13-command-three-clicks original README and suite-comparison evidence: three real receiver 403s and matching configuration do not reveal the decrypted receiver; do not replay or guess it.

## Stop and next eligibility

Actual challenge receiver remains UNKNOWN. COMMAND_GET remains FAIL_REAL_INVALID_RECEIVER; COMMAND_POST remains PASS_CONTRACT / REAL_UNKNOWN. No production deployment, restart, hot patch, disk cleanup, database access, external messages, GitHub push/merge or official tag. PRODUCTION_DEPLOY_PERMISSION=NONE; EVENTS=BLOCKED_CAPACITY_DEPLOYMENT; BLOCKED_OWNER_ACCEPTANCE_MISSING applies to official completion, not to the local test result.

Retain the requested independent worktree (~31 MiB source, no dependency copy) as the reviewable candidate until integrated or superseded, then archive through the managed worktree tool. No temporary server/container/build cache was created. Local rollback is to discard/revert this candidate; production needs no rollback because it was untouched. Any future release must preserve later main changes, satisfy the existing capacity gate, obtain exact-version approval, and then collect one real challenge safely. Do not promote this older production-based branch over later fixes.
