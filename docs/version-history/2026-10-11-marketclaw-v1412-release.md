# MarketClaw v1.4.12 frozen mobile UI release

- Date/author: 2026-10-11, Codex executing owner's explicit v1.4.12 release approval and subsequent metadata/direct-blocker correction authorization.
- Objective: publish the confirmed four-module mobile UI, retaining three reply levels and honest single-suggestion status. Runtime fixed at `0408534a106a746110528a3277620f76f992ec62`; no new business/UI changes.
- Owner acceptance: four final screenshots explicitly confirmed. Actual isolated-app copy, save/reload and customer switching passed; subsequent three-level component-handler tests passed (17 tests). Production phone recheck remains pending; DataZone REAL_E2E_PASS=NO and is outside this release.

## CHANGE_SCOPE

- `.github/workflows/v1-release-gate.yml`: bind existing gate to v1.4.12.
- `scripts/wecom-p0-release-scope.js` and its tests: exact version/file scope, immutable owner-approved application SHA, unchanged runtime enforcement.
- `deployment/shared-host/scripts/release-formal-slot.sh`: allow explicitly selected empty internal MarketClaw restore network, never remove a borrowed network; compare unrelated-container identity/state/health, not changing elapsed uptime.
- `scripts/release-production.test.js`: focused actual shell-path tests for network reuse, isolation rejection and cleanup ownership; stable health snapshot contract.
- `deployment/shared-host/RUNTIME_DEPENDENCY_LOCK.properties`: regenerate exact deployment-file hash.
- This record, INDEX and original master: authorization, scope and release evidence.
- No incidental refactor, dependency update, interface change, OAuth change, permission change, production-secret change or shared configuration change.

## DATABASE_CHANGE

- No new migration in this correction. Frozen candidate includes the already-reviewed additive nullable conversationScope and short unique index; existing unique index retained for v1.4.9 compatibility. No business rows modified/deleted by migration.
- Before cutover: current production dump + storage/deployment backups, isolated restore and candidate migration validation are mandatory. Preserve v1.4.9 image/env and all existing backups; application rollback does not restore/overwrite live customer data.

## Deployment record

- Candidate metadata correction in progress; GitHub gate/image and production deployment not yet completed at this commit.
- DEPLOY_STATUS=PENDING; VERSION=v1.4.9 (last observed production); COMMIT=e4c576ff2441af3ec661ef214d2cb3c7d88eaeca; HEALTH_STATUS=HEALTHY; ROLLBACK_READY=EXISTING_V149_PRESERVED_NEW_RESTORE_PENDING; SCOPE_AUDIT=RUNTIME_UNCHANGED; REGRESSION_STATUS=PRIOR_VALID_RESULTS_REUSED_TARGETED_CHECKS_PENDING; BLOCKER=NONE_AFTER_TARGETED_FIX_PENDING_VERIFICATION.
- Current production and rollback assets must be inventoried read-only after completion; no cleanup of historical images/backups is authorized.

## Verified release identity / evidence

- First cutover: candidate and public production route/HTTP checks passed; an incorrect post-check SQL field (`status` rather than existing `authorizationStatus`) caused automatic application rollback. Rollback actually completed to healthy v1.4.9 without database restore or business-row changes. Scoped-result count remains 0; additive migration is retained. Only the check's field name is corrected to the actual Prisma/production schema. This is not an authorization/binding repair. Verified backup and original pre-migration dumps remain preserved.

- Second pre-cutover stop was an existing identity-check contract defect, not an incorrect image: GitHub registry index is `132bcd2c...`, while Docker 29 loads the archive's selected Linux platform manifest `5271f2ce369d65450f50f5841674817d51719f7452ad80be014ec641eb34c2d2`. Reassessed the actual OCI archive and Docker output before any retry. The narrow correction verifies the official archive SHA, its single tagged platform descriptor, the descriptor's content hash and the loaded manifest/config identity. Real server read-only proof PASS; 17 targeted tests PASS including substituted hash/tag/image/manifest rejection. Application image/tag unchanged; no production migration or cutover occurred during either pre-cutover stop.

- Release commit: `be40214088b4af0d46fafe0d1dcd13e9dfe5b4f9`; annotated v1.4.12 tag object `d246372fae628f726763f0ba0b3906db22ad0e24`.
- Local targeted tests: 15/15 PASS; exact committed scope 65 paths PASS; runtime diff against approved 0408534 empty; dependency lock 444 entries PASS; secret residue scan all categories zero.
- Existing GitHub Release Gate `38141093588`: 53/53 steps SUCCESS. Official Release Image `38141544949`: SUCCESS (single build attempt).
- Immutable image manifest `sha256:132bcd2c9b265cf3c4e15b33c73f1cdf583d350d0581396a9d80e583415a7254`.
- Official offline TAR SHA-256 `4571282327d3d50cd6f1159b656d7fa1569347f35f47f5c017cd7ceec8132fee`.
- Local metadata: workspace `release-artifacts/v1412-be40214/release-build.json`; server release directory `/opt/marketclaw/release-artifacts/1.4.12-be402140/`.
- Pre-deployment read-only: v1.4.9/e4c576ff app healthy; rollback image and environment available; new migration not applied; shared configuration six-file hashes unchanged. Existing restore network `marketclaw-restore-20260912t110743z` internal=true, containers=0; no network deletion or shared-pool change.

## Related Versions (original records read)

- Direct deployment-tool correction after first isolated restore attempt: official postgres temporary bootstrap server accepts Unix sockets but has `listen_addresses=''`; the old socket-only readiness check admitted the bootstrap shutdown window. Production remained v1.4.9 healthy and migration count stayed zero. Correct readiness to TCP loopback, and timestamp each backup attempt so the first backup remains untouched. This changes only the GitHub-tracked deployment helper and hash/test records; reuse the existing v1.4.12/be40214 official application image without rebuilding or overwriting its tag.

- `MOBILE_REPLY_LEVELS_RESTORED`: same owner-confirmed UI; fixes runtime identity at 0408534 and prevents old v1.4.11 artifact from being presented as the final design.
- `MARKETCLAW_V1411_MOBILE_RELEASE`: direct predecessor and actual isolated copy/save/switch acceptance; preserve valid evidence, existing immutable assets and no-prod-change conclusion after network pool failure.
- `MARKETCLAW_V1410_PRODUCTION_RELEASE`: short index and additive migration compatibility; retain v1.4.9 rollback and do not repeat unrelated development/tests.
- `WECOM_DATAZONE_V1410_CLOSURE`: official permissions remain external pending; do not claim production deployment proves true conversation ingestion.
- `WECOM_ENTRY_RECOVERY_V149`: observed stable production identity and accepted OAuth flow; do not alter employee/tenant bindings or OAuth.
