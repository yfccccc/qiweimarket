# V1428_DEPLOYMENT_REPAIR_20261105

Date/author: 2026-11-05 Asia/Shanghai / Codex. Status: LOCAL_VALIDATION_IN_PROGRESS, NOT_DEPLOYED.

Objective: deploy the already approved v1.4.28 artifact, then perform real administrator authorization and phone acceptance. Application target remains 9199211c02ec3845fa53680e0790b69322243c69, registry digest sha256:da50dd84506ad28a7346dfb19c64c32cefde146d2f4fdfaf16f43d79e0afea24. Tooling changes must not rebuild or substitute that image.

## Baseline and change scope

Branch codex/v1428-deployment-repair starts at the exact main/application target. The onboarding branch and all untracked historical evidence remain preserved. Its sole uncommitted acceptance-report change is saved as `preserve-yuanpei-acceptance-before-v1428-release-repair-20261105`; restore it to the onboarding branch after the isolated repair. No unrelated commits are included.

Reuse only PR93 head 1ecc51d2ab773269b8a958dab9fc62e2549f1663's fixed-artifact transport, metadata identity and registry digest/label/BUILD_ID checks, reviewed from source. Do not merge PR93, import its resource-finalization/deletion code, or treat its draft status as approval of this delta. The new branch requires its own full CI and Release Gate.

CHANGE_SCOPE: release-production.ps1 and release-formal-slot.sh; one narrow capacity-window supervisor and its tests; existing release/scope/security tests; a separate exact CI test profile; formally regenerated runtime dependency lock and two exact generated environment declarations; this record/index and the existing release standard. No application, schema, authentication, dependency-package, production Compose or business changes.

DATABASE_CHANGE=NONE for the repair. Deploying the original v1.4.28 still requires its existing ADD ONLY notification-table migration against the production baseline; this has not run in production.

## Behavior

- Existing immutable artifacts replace the old wrapper's push/tag/build actions. Registry mode checks exact RepoDigest, OCI version/revision and BUILD_ID; offline identity checks remain available under the normal standard.
- Default common.sh remains byte-for-byte unchanged. The owner-approved exception is restricted to this version/SHA/digest, production URL and instance, and one fixed approval ID. A root-private, exclusive receipt is consumed before starting the runner and never deleted by the tool. The supervisor supplies a per-process session and checks expiry, supervisor process identity, actual free space and measured growth budget before critical steps and every second. Successful/failed completion ends the receipt; stale/crashed receipts cannot be reused. Sampling is not a claim to measure subsecond peaks.
- Missing measured image unpack, backup, restore, migration WAL or startup budget evidence is a refusal, not zero growth. The window includes compressed/unpack staging plus rollback reserve. No capacity evidence or executable production exception has yet been issued.
- Deployment compares a read-only fingerprint of the original tenant authorization rows, instead of requiring active in advance. It never writes authorization rows. Technical success reports DEPLOYED_AWAITING_AUTHORIZATION or AUTHORIZED_AWAITING_ACCEPTANCE; only real installation, phone and isolation acceptance can establish FULLY_ACCEPTED. The unchanged auth-mode still rejects WeCom sessions when corporate authorization is not active or is cancelled.
- Application rollback reuses the previous image/runtime snapshot and never restores the live database. The additive notification table and new customer/authorization records remain.

## Actual verification / external conditions

Local targeted execution: existing release tests 12/12, exception/digest/lifecycle/interruption tests 11/11, scope regressions 32/32; authorization/session/runtime regressions 44/44. TypeScript, production-mode build, Prisma generation/schema validation, dependency security contract (25 negative cases), lint/scope regression, secret residue scan and callback protocol validation passed. Locked npm ci reported zero vulnerabilities. These are local synthetic tests, not production or Tencent evidence. Database acceptance initially failed because no localhost database was running; a temporary native PostgreSQL 17 synthetic-only database is used for local transaction/HTTP tests (not production-backup recovery). Cloud PostgreSQL 16 integration, full CI and Release Gate remain pending.

The capacity supervisor signals once so it cannot repeatedly interrupt application recovery. The formal runner's activated-stage failure/signal trap attempts the previous application image and restores its runtime pointer, without restoring the production database. Explicit shell tests cover signal/failure before and after activation; these do not establish production rollback acceptance.

The Windows administrator-only query returned C: FullyDecrypted, Protection Off, 0% encrypted, without reading recovery keys. After explicit streaming-encryption approval, the production dump was encrypted on the server with CMS AES-256 before SSH transport to the approved ACL-restricted local backup folder; the non-exportable RSA private key is held separately in the Windows CNG certificate store. Ciphertext/decrypted hashes and 377 archive entries were verified, and the backup was restored into an isolated network-none tmpfs PostgreSQL container: 47 tables, 30 completed migrations, 8 customers, 8 employee bindings, 5 authorizations, 26 attempts. No plaintext file was written to C:. This is restore evidence, not candidate migration evidence. No production data was changed. Task evidence is retained outside Git under release-artifacts/v1428-deployment-preflight.

Local database tests passed for existing-tenant binding, unified identity, cross-tenant write rejection and HTTP authentication. The notification database suite failed at later_create_and_stale_cancel because its immediate recovery scan saw zero due rows; this is unresolved local evidence, not a pass. The same unchanged application suite must pass the PostgreSQL 16 cloud gate. Further unrelated test expansion was stopped at the owner's direction; the local synthetic PostgreSQL process was stopped. The GHCR secure masked-input window is open; a pull result is still pending. Production deployment, real authorization and phone acceptance have not run.

## Related Versions / source context read

- 2026-11-03-yuanpei-authorization-local-validation: current auth mechanisms already exist; preserve PR91 ACK and PR92 transition, and distinguish local diagnostics from the deployed image.
- 2026-11-02-yuanpei-joint-acceptance-plan: real administrator/employee acceptance remains necessary; do not replace it with tests.
- 2026-11-02-yuanpei-no-expansion-capacity: preserve all assets and avoid repeating scans; this round's explicit one-time approval supersedes only the static capacity block.
- 2026-11-01-wecom-formal-transition and formal-transition-database: exact identities, browser context, transaction/cancel ordering and historical guards remain frozen.
- 2026-10-28-wecom-callback-ack-recovery: durable ACK is not business success; do not auto-consume historical unbound exchanged results.
- 2026-10-24-yunmubao-smart-reply-incident: read the original one-use capacity exception and observed peak record; reuse the safety principle, not that version's approval or capacity numbers.
- PR93 source and MARKETCLAW_V1_RELEASE_STANDARD: reuse fixed-artifact acquisition and existing backup/candidate/rollback sequence without the unrelated cleanup mechanism.

UNIQUE_GOAL=原配精材正式安装、授权及手机业务验收
DEVIATION_VALUE=0; DEVIATION_STATUS=owner-scoped release-tool repair only
GOAL_PROGRESS=local repair validation in progress; PROGRESS_DELTA=initial 54 tests pass
已完成=initial source repair and local checks; BLOCKER=GHCR secure login, approved encrypted backup destination, remaining validation
NEXT_SINGLE_ACTION=complete exact-branch local and cloud validation while external access is resolved
