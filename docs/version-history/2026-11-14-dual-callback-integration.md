# DUAL_CALLBACK_INTEGRATION_LOCAL

2026-11-14 / Codex / LOCAL_TARGETED_AND_TYPES_PASS; NOT_RELEASE_READY.

Objective: one minimal command/events integration for real Yuanpei message ingress, under PR108 #6879023879 and PR110 #6879044920. No reply feature, new infrastructure, production write or gate modification.

## Baseline and actual change

Reuse e0c4994b20e79557f2dd2bdef7ef7cd8cb02e156 in its existing worktree. Its original branch remains pinned. Its ancestor c7ab2a7e0f0ce44192aa7549e40e4140012195f1 contains the complete v1.4.35 events GET/POST repair; e0 already carries a6e5f51 SHA-only command GET diagnostics. Reapplying either implementation would duplicate work.

PR112 /856bb837d1b1f2d918bd4467b3d5fd4eac3385ff fixes a separate command POST missing-Suite fallback. The reviewed original e0 patch passes git apply --check and is applied unchanged: callbackConfiguration("instruction", urlKind === "instruction"). The adjacent comment is corrected. No cipher, signature, GET, events handler or authorization business logic is rewritten.

Reuse PR112's eight tests, adapting only the baseline reference and existing instruction/data API. They now load actual integrated source, reproduce the old fallback, assert 503 without Suite, Suite success, Corp/unknown/signature refusal, unchanged events behavior, and prevention of the real command route's business handler when configuration is missing. The existing callback protocol entry imports these tests without changing CI workflows.

CHANGE_SCOPE relative to e0: one runtime file, two test files, this record and INDEX (five paths). DATABASE_CHANGE=NONE. No dependencies, configuration, permissions, tenant data, reply code, model, build configuration or deployment mechanisms changed. SuiteID remains the only command identity; Corp comparison is diagnostic only.

## Validation and evidence reuse

- Actual integrated diagnostic/events tests: 17/17 PASS.
- Actual command POST tests: 8/8 PASS through the existing protocol entry; protocol acceptance PASS including 16 paired GET, six data adapter and four data route checks.
- Full project TypeScript --noEmit --incremental false: exit0. Existing dependencies reused; no installation or Prisma regeneration.
- These limited reruns are necessary because the shared verifier now contains the POST fix. Prior official SDK interoperability, durable ACK/database, unchanged application build and v1.4.35 image/recovery evidence are reused, not rerun.
- No new full build, cloud CI/Release Gate or OCI artifact is claimed for this integrated head. Existing e0 build and v1.4.35 CI/image checks are baseline evidence, not certification of the changed head.
- Local Request/Response tests mock provider/persistence boundaries; they are not real Tencent, production latency, customer message or phone acceptance.

The sole operational evidence directory is C:/Users/Administrator/Documents/New project 14/docs/acceptance/2026-11-14-dual-callback-integration/. Its matrix identifies source blobs, ancestry, preservation and the candidate commit. The sole Master remains C:/Users/Administrator/Documents/New project 14/marketclaw-pr91-maintenance/marketclaw_master.md.

## Release boundary and rollback

The candidate intentionally continues the production-based PR110 lineage. It is not authorization to merge over main717ca010 or discard newer main customer protections. Existing PR110 can receive a reviewed fast-forward after explicit delivery/scope approval; no duplicate PR is needed. PR112 remains the protected source implementation.

The unchanged v1.4.35 scope pins d6b22e3 runtime and exactly nine files; it cannot certify these additional runtime changes. Preserve that historical profile. A separate exact integration test profile, branch mapping and dependency freeze require the manual approval explicitly stipulated by both comments. This round prepares that concrete scope but does not modify any gate.

v1.4.35 tar/digest remain immutable and cannot be relabelled as the integrated candidate. A future authorized integrated artifact must be built once from its own passing head; no official tag/artifact is created now. Normal capacity and explicit target-specific approval remain mandatory. Current bounded read-only preflight: production v1.4.33 healthy, 12,991,991,808 available bytes, 90% used, normal capacity FAIL. Both real runtime sources still lack WECOM_CORP_ID and retain their prior hashes and root:root0600 permissions; no values written.

Reuse the existing formal deployment and rollback path. The sole proposed configuration delta is WECOM_CORP_ID in both verified runtime sources, using the already confirmed provider value via a secure channel; no raw identity is stored here. Back up both exact files, apply atomically per file, restore the first if the second fails; preserve permissions and all other keys. A future rollback restores the captured image/pointers and both runtime files without reverting database contents. Bind the actual recovery parameters before release; the unrelated Nginx-upstream rollback script is not a substitute.

Use one approved integration activation for both callbacks and one isolated backend verification window to obtain SHA-only evidence. An actual unknown/Corp command receiver remains rejected. Fingerprint evidence determines any later minimal fix; the number of later repair releases cannot be promised before the identity is known. Temporary diagnostics must be removed by the approved rollback/withdrawal plan; do not claim one activation permanently solves an unidentified receiver.

## Related Versions and originals consulted

- Recent integration-worktree records 2026-11-14-command-diagnostic-v1435-integration, 2026-11-13-command-diagnostic-final-readiness and 2026-11-13-command-receiver-diagnostic: reuse GET/events combination and the final five hash/match fields; preserve older evidence, not superseded length logging.
- Recent main-line records 2026-11-14-command-post-suite-only, 2026-11-11-yuanpei-customer-foundation-v1 and 2026-11-11-customer-batch-handover-v1: reuse the existing POST rule and tests; do not overwrite unrelated main business changes.
- 2026-11-05-wecom-callback-observation: preserve exact echo, sanitized correlation and the distinction between handler and network time.
- Relevant original sections of 2026-10-28-wecom-callback-ack-recovery: preserve durable ACK and deferred authorization handling; no new queue or database design.
- Official v1.4.35 PRODUCTION-EXECUTION.md and the sole Master's actual maintenance records: reuse immutable artifact and dual-runtime recovery; past capacity exceptions and removal permissions do not authorize new cleanup.

UNIQUE_GOAL=real Yuanpei WeCom ingress; DEVIATION_VALUE=0; DEVIATION_STATUS=IN_SCOPE; GOAL_PROGRESS=one local integrated candidate prepared, real acceptance incomplete; PROGRESS_DELTA=missing POST rule integrated into existing GET/events combination; 已完成=original patch reuse and affected checks; BLOCKER=exact integration scope approval before cloud gates, then normal production capacity/target approval; NEXT_SINGLE_ACTION=approve the five-file gate binding proposal for existing PR110. PRODUCTION_DEPLOY_PERMISSION=NONE; BLOCKED_OWNER_ACCEPTANCE_MISSING.
