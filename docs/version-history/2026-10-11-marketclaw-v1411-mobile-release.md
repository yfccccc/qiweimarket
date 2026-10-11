# MARKETCLAW_V1411_MOBILE_RELEASE

- Date: 2026-10-11; author: Codex under owner instruction.
- Status: CANDIDATE_FROZEN_PENDING_GITHUB_GATE.
- APPROVED_VERSION=v1.4.11. Owner explicitly selected a new version, authorized the complete local → GitHub → server procedure, and required phone acceptance after deployment. No repeated phase approval required.
- Objective: deliver the already completed compact four-entry mobile UI, not additional functionality or a new release system.
- Production baseline: v1.4.9 / e4c576ff2441af3ec661ef214d2cb3c7d88eaeca. Preserve its application image/configuration as direct rollback.
- Fixed application: fae0af26af260a99b111fd620ed4e471dec11159. Existing v1.4.10 tag/image at df04deb remain unchanged and are not substituted for this UI.

## CHANGE_SCOPE

- Existing UI: components/smart-reply-panel.tsx, components/wecom-sales-workspace.tsx, components/wecom-sales-workspace.module.css, components/customer-operations/customer-manual-followup-form.tsx. Compact header, one safe-copy action, advisor judgment plus one action, folded catalog/history; populated followup fields remain visible for human confirmation.
- This release continuation: exact v1.4.11 profile and negative tests in scripts/wecom-p0-release-scope.js and its test, existing GitHub gate version, existing master/history and this record. No application changes after the fixed UI commit.
- Previously prepared DataZone-safe main-application changes and short-index compatibility fix are inherited. No upload, review submission, permission enabling, production callback/key change or real chat processing. Disconnected status stays truthful.
- No OAuth, tenant/member relationship, customer/knowledge data, shared Nginx or unrelated project changes. No incidental refactoring or new release tooling.

## DATABASE_CHANGE

ADD ONLY: nullable WecomSmartReplyResult.conversationScope and unique WecomSmartReplyResult_scope_message_key (38 bytes). Preserve old unique index and existing data. This migration has not previously run on production at the last read-only observation; recheck current state before deployment. Restore the new full backup in isolation and rehearse migration before production. Application rollback to v1.4.9 uses the compatible forward schema; no automatic destructive database restore.

## Verification and stop conditions

- Reuse unchanged local TypeScript/current-conversation checks, actual-component layout evidence at 320/390/768/1024/1440px, and PostgreSQL index/rollback tests. Layout fixtures are synthetic and not phone/OAuth/DataZone acceptance.
- Execute the new version profile tests and exact committed-scope check, security scan, then required GitHub gate on the final commit. Build one new immutable official image after that gate; no repeated local full matrix or dependency installation.
- Before cutover: current read-only topology/image check, full database/storage/deployment backup with verified restoration, retained v1.4.9 image and environment, migration rehearsal and candidate routes/health/build identity. Post-cutover failure restores the previous healthy app.
- Necessary gate failure stops this attempt without automatic repeated fixes/retries. Physical phone acceptance remains pending until the owner operates the updated production entry.

## Related Versions and history read

- MARKETCLAW_V1410_PRODUCTION_RELEASE (original read): short-index/recovery evidence, immutable old image conflict, actual UI sources and layout evidence; do not overwrite v1.4.10 or repeat passed checks.
- WECOM_DATAZONE_V1410_CLOSURE (original read): independent review package, honest disconnected state, no real E2E claim and forward-compatible schema.
- WECOM_CONVERSATION_V1410_PHASE1 (original read): official approval/configuration remains external; no production permission changes as part of this app release.
- WECOM_ENTRY_RECOVERY_V149 (original read): preserve successful mobile OAuth and exact existing shared-host rollback route.

## Production acceptance

DEPLOY_STATUS=NOT_STARTED; VERSION=v1.4.9_BASELINE; COMMIT=e4c576ff2441af3ec661ef214d2cb3c7d88eaeca_BASELINE; HEALTH_STATUS=LAST_OBSERVED_HTTP_200; ROLLBACK_READY=RECHECK_BEFORE_DEPLOY; SCOPE_AUDIT=EXACT_PROFILE_PENDING; REGRESSION_STATUS=LOCAL_RESULTS_REUSED_GITHUB_PENDING; BLOCKER=NONE_AT_CANDIDATE_PREPARATION. Physical phone and DataZone real E2E: NOT_RUN for this candidate.
