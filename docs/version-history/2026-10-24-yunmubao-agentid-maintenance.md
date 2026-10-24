# YUNMUBAO_AGENTID_MAINTENANCE_20261024

- Date: 2026-10-24; author: Codex, under the owner's explicit single-record maintenance authorization.
- UNIQUE_GOAL: restore ChengDaoAo's original WeCom customer entry by repairing missing application metadata only.
- Status: LOCAL_AND_GITHUB_CHECKS_PASS; production dry-run PASS; backup destination approval, backup/restore, production write and real WeCom acceptance pending.
- Production remains v1.4.23 / `686d8a460a718087cdd92ffa78bf152c1742cb81`, image `sha256:a641f9abdc2007434c8ccf4aa68c3c50009f6330882bb1d68b72c7a952297777`. PR #87 is not deployed.

## Scope and identity

Fresh read-only observation at 2026-10-24 13:17:43 +08 confirmed ecs-197424, the existing healthy application and database, unchanged other project containers, and root available 13,282,852 KiB / use 89%.

Official `service/v2/get_auth_info` at 2026-10-24T05:18:02.279Z confirmed SuiteID `wwae11000262742fc3`, encrypted CorpID `wpBti9DwAA0wq8iNHnSYXIAF9bcGmq7A`, enterprise 湖州云木宝供应链管理有限公司, exactly one MarketClaw application (AgentID `1000002`), and the verified employee `woBti9DwAAtnGavwOvoIcHYT0lezuFyA` in `allow_user`. Local enterprise `cmvjbl7240006pj0r9vmlhkrd` and authorization are active; stored AgentID is null. Enterprise verification type `unverified` is not an authorization revocation. Existing valid interoperability-license evidence is reused, not queried again.

CHANGE_SCOPE: one standalone maintenance script, its real PostgreSQL tests, one scoped one-time GitHub check, this record and its index entry. No application/dependency/schema/deployment changes. The branch is based on the already checked PR #87 head `119f5cfa2ac74ebd6e60a72607092479965c8d93`; only the standalone reviewed maintenance file is eligible for execution using the existing v1.4.23 image. This does not merge or deploy PR #87.

DATABASE_CHANGE: exactly one existing `WecomAuthorization.agentId`, null to the freshly verified official value. No schema migration; no employee/identity/role/tenant/customer/history/draft/review configuration edits. Original authorization timestamps and all other fields stay byte-for-byte equivalent. No credential values in evidence.

## Safeguards and validation

The candidate does not hardcode AgentID. It obtains fresh official proof, checks exact suite/corporation/company, unique application and member scope, then takes a serializable row-locked transaction. It rechecks the full authorization fingerprint, permanent-credential ciphertext, enterprise and employee identity fingerprint. Active status and unchanged ownership are mandatory. Conflicting values, multiple applications, stale proof or concurrent changes stop. Correct existing values return an idempotent no-op.

Apply requires a fresh verified off-host database-backup receipt matching the exact authorization fingerprint and running image/commit. A root-only, exclusive-create, fsynced metadata snapshot is written before the update. Conditional rollback restores only AgentID to null when the complete post-change fingerprint and related identity state still match; otherwise it stops. Whole-database restore is a disaster-recovery option, never an automatic rollback over newer production data.

Local isolated PostgreSQL acceptance: `node --test scripts/repair-yunmubao-agentid.test.cjs` PASS, 7 tests, 0 failures. Includes official identity mismatch, zero/multiple apps, missing member scope, revoked authorization, expired proof, missing/unverified backup, credential changes, injected database failure, two simultaneous real database clients, exactly one successful write, idempotency and executable rollback. All tables/rows are compared; the synthetic customer, original followup author/history, owner, next due time and private draft remain unchanged. Synthetic official AgentID is 7654321, proving no dependency on 1000002. Syntax check and existing security-residue scan PASS.

## Applicable operational gates

The 35 GiB / 70% deployment threshold currently FAILS. It is not lowered or reported as passed. `MARKETCLAW_DEPLOYMENT_PROFILES.md` applies it to deployment; the RC8 runbook applies it before reload; `MARKETCLAW_V1_RELEASE_STANDARD.md` applies it to the formal artifact/backup/unpack/migration/activation chain. This operation has no deployment, reload, image transfer, migration, traffic switch or application/configuration replacement. Existing `backup.sh` does not itself invoke `capacity_gate`. A bounded one-row maintenance operation follows the existing independently reviewed maintenance precedent, with fresh off-host backup/restore and unchanged immutable application runtime. This is a scope applicability determination, not a capacity exception or permission to release PR #87.

Before mutation: verify the immutable GitHub maintenance candidate and its checks, current runtime identity, production read-only dry-run, bounded backup size, off-host dump checksum and actual isolated local restoration. Do not move large artifacts onto the low-capacity server. Revalidate official identity immediately before apply. Stop on any inconsistent condition.

After mutation: verify the exact changed field and untouched fingerprints, then original authenticated signature request and real employee entry. A successful data write or signature probe alone is not real WeCom customer acceptance. Followup writes are restricted to already authorized isolated test customers. No messages are sent.

## Historical context and Related Versions

Read the three latest original records: `2026-10-23-wecom-entry-recovery-v1424.md` (known null-AgentID signature rejection, valid license and undeployed PR #87), `2026-10-22-customer-handover-v1423-release.md` (actual production identity, backup and capacity incident), `2026-10-22-customer-handover-local.md` (preserve shared visibility, original authors and private drafts).

Also read `2026-10-10-wecom-toolbar-oauth-v148.md` and its maintenance script/tests: independent immutable-runtime data maintenance, exact-row guards, backup restore and restrictive snapshot permissions are reusable principles; the old binding-repair script is not executed. PR #73 remains a historical draft, not evidence of a merged app release. `2026-10-10-wecom-entry-recovery-v149.md` shows why successful data maintenance cannot stand in for the employee's real phone acceptance.

## Immutable maintenance candidate and current execution evidence

- Independent [PR #88](https://github.com/yinuocheng123-cloud/qiweimarket/pull/88), candidate `c9411f0188ae757e5d66e7601bb6bc94834065f4`. No official branch merge, tag move, image build or app deployment.
- [Maintenance check 40066242902](https://github.com/yinuocheng123-cloud/qiweimarket/actions/runs/40066242902) PASS: isolated PostgreSQL transaction tests, production dependency audit, secret scan and exact unchanged runtime/deployment diff. Existing PR #87 application CI and Release Gate cover the unchanged base only; they do not mean PR #87 is live.
- Production read-only dry-run PASS, expectedChangedRows=1, actualChangedRows=0, official AgentID=1000002. Authorization fingerprint `fa22068ccb27334cb51b0a68a5e0c1df3b7fa778055acfc6407b2c7a24ed55d5`; related identity fingerprint `9c338cadbc5d222f663daafd8f6a231c20256235a658c638bd3c377461aecffc`. These fingerprints contain no credential values.
- Production database size observation: 12,743,139 bytes. Backup is planned as a direct SSH stream to restricted off-host storage, followed by a real loopback-only restore. No full data content will be displayed.
- Automatic approval review rejected the attempted full-database export before execution because the precise local destination had not been explicitly approved. No dump was created and no production data changed. Owner confirmation requested for `secure-backups/yunmubao-agentid-20261024` under the existing project workspace, isolated local restoration and retention of the protected backup. This access control is not bypassed using a different export route.

DEVIATION_VALUE=0; DEVIATION_STATUS=NONE. GOAL_PROGRESS=local tests, GitHub checks and production read-only preview pass. PROGRESS_DELTA=exact immutable candidate and single-row production preview confirmed. 已完成=guarded repair, executable rollback, local/GitHub validation and read-only preview. BLOCKER=explicit backup destination confirmation, then backup/restore and real WeCom acceptance. NEXT_SINGLE_ACTION=complete the protected backup and real restore after destination confirmation; production write remains pending.
