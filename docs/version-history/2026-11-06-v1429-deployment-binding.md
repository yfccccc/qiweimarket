# V1429_DEPLOYMENT_BINDING

2026-11-06 / Codex. Deployment tooling validation; not production acceptance.

Owner explicitly approved v1.4.29 deployment, its separate one-use capacity exception, exact target adaptation, removal of the two exited MarketClaw candidate containers, encrypted backup and isolated recovery. Production target remains commit f641be5ab6a0de74b2572ce7b72044d5426457a5 and digest sha256:256830874d0ed4e4cc229b420b5f2e6ee209ac888bcecefd8c4cb59d17093c97. No new official image or tag is needed.

## Root cause and change scope

The existing supervisor correctly accepts only v1.4.28; its receipt has ended. Rebind its exact version/commit/digest, execution directory, approval ID, receipt path and earliest approval time to this authorized deployment. Keep two-hour expiry, exclusive receipt, process ownership, reserve checks, growth monitoring, cancellation and application rollback unchanged. Require at least the approved conservative 1.25 GiB each for compressed/unpacked allowances; do not present those allowances as observed peaks. Old v1.4.28 identity and receipt must be rejected.

Only the supervisor, its tests, exact nine-file CI scope, dependency contract selector and this version record/index change. Historical scope profiles and default 35 GiB/70% policy remain unchanged. The application, database, authentication, callback behavior, proxy configuration, Compose files and runtime dependency lock do not change. DATABASE_CHANGE=NONE. Package and lock must exactly match the released commit. Necessary cloud tests validate the changed tool branch; previous PR95/application evidence remains valid and is not re-triggered.

## Current evidence and acceptance boundary

Read-only production checks confirm v1.4.28 healthy, 17.738 GiB available, 84.31% used, 31 completed migrations and none unfinished. Target has no schema/migration difference. Current v1.4.28 image is retained as rollback, with no database restore during application rollback. Two exited old candidate containers block the runner; only those exact containers may be removed under the explicit owner approval, never their volumes/images or other businesses.

A fresh CMS-encrypted backup was streamed to an ACL-restricted local folder without plaintext disk files. Checksum/archive verification passed; actual network-none tmpfs restore passed: 48 tables, 31 migrations, 8 customers, 8 employee bindings, 5 authorizations, 27 attempts. Temporary restore container was removed; ciphertext and evidence retained. GHCR hidden-input operation is separate and pending at record creation. The formal runner must still create/verify its immediate pre-switch backup and rollback configuration; live conditions remain mandatory.

Targeted capacity/scope regressions and exact dependency contract are required for this delta. Cloud results and final tooling SHA are recorded after checks without modifying the checked application artifact. Stop on any failing capacity/backup/restore/identity/health condition. This record does not establish Tencent URL validation, formal authorization or employee phone login.

## Related Versions / original context read

- 2026-11-05-wecom-callback-observation: minimal GET diagnostics are already released; do not change or rebuild them.
- 2026-11-05-v1428-deployment-repair: reuse one-use supervisor and formal runner; old receipt cannot authorize a new version.
- 2026-11-01-pr92-ci-scope: exact separate tooling profile retains frozen runtime and dependency checks instead of relaxing historical scope.

Next: finish changed-tool checks, obtain exact image, enforce approved deployment conditions, then one real Tencent validation. Reverting this tooling change restores the previous binding but never revives its consumed approval.
