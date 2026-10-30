# PR91 formal delivery — v1.4.27

- Date: 2026-10-31 (Asia/Shanghai); author: Codex under the owner's PR91 execution order.
- UNIQUE_GOAL: release PR91 and establish real WeCom installation and phone use.
- Status: RELEASE_PREPARATION; no production deployment or real WeCom acceptance claimed.
- Baseline: PR91 048f16e2b01b80a9f6a61bb739af8b11c92f0876; main 35a7ab2882f7e35c57474b47bde467e2c6563c3f; historical production v1.4.25/90f05d7, subject to fresh observation.
- Version v1.4.27 is reserved for this candidate, not yet tagged. Existing v1.4.26 image must never be rebuilt or overwritten.

## Scope and evidence

331ac36 changes only the Gate's isolated model-preparation version argument and documentation. 048f16e changes only the callback record and index. PR90 head 66279b2 and production 90f05d7 are ancestors; frozen runtime e514dde retains the accepted model, customer entry and clipboard implementations. Runtime/build inputs remain unchanged from e514dde.

CHANGE_SCOPE: register v1.4.27 in existing exact scope/dependency contracts and workflow selectors; retain strict 27-file delta against 66279b2. The release-image workflow exposes the one build's digest to a separate GitHub runner which actually pulls by digest and verifies labels, BUILD_ID, model, isolated migrations and startup. Optional Actions attachment uploads cannot block registry delivery. No production script, capacity threshold, dependency or application modification in this preparation.

DATABASE_CHANGE: inherited ADD ONLY migration 20261028000100_wecom_authorization_notification. Production NOT_RUN. No destructive migration or rollback table deletion permitted. Fresh production backup and real isolated restoration/migration/old-app compatibility rehearsal remain required after capacity passes.

## Acceptance and stop conditions

Final merged SHA must receive complete CI and Release Gate using workflow_dispatch checkout of that exact identity. Formal image builds once after passing, and independent digest pull must pass before deployment. Production >=35 GiB free AND <=70% used, backup/restore, rollback and other-service safeguards remain unchanged. Cleanup requires the owner's confirmation of an itemized proposal. The owner's execution order sequences genuine isolated-enterprise and phone acceptance after controlled deployment; no simulated callback or desktop browser result counts as real WeCom acceptance.

The prior credential-exposure audit remains valid within its recorded limits. No plaintext credential enters source or evidence; actual chat sharing/access/retention cannot be inferred. No unilateral rotation.

## Context and Related Versions

Original records read: 2026-10-28-wecom-callback-ack-recovery.md (durable receipt, recovery, CI fixes and additive rollback); 2026-10-25-mobile-reply-copy-feedback.md (preserve PR90 and avoid rebuilding its image); 2026-10-24-yunmubao-smart-reply-incident.md (accepted 260428 runtime and nontransferable capacity exception); 2026-10-24-yunmubao-agentid-maintenance.md (preserve real accepted entry and customer data). Existing 2026-10-31 gate-review acceptance record supplies precise-SHA and exposure-audit boundaries.

UNIQUE_GOAL=PR91 formal delivery and actual WeCom use; GOAL_PROGRESS=formal identity preparation; PROGRESS_DELTA=new formal version registration and independent registry verification; DEVIATION_VALUE=0; DEVIATION_STATUS=NONE; 已完成=source lineage and minimal release change review; BLOCKER=final checks/artifact/capacity/backup/real acceptance pending; NEXT_SINGLE_ACTION=validate exact candidate then finalize merged release identity.
