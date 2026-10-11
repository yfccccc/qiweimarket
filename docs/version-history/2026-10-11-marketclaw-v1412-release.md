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
