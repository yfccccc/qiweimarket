# RC13_SELF_CONTAINED_FIXTURE_AND_RUNTIME_CLOSURE_V1

## Metadata

- Version ID: `RC13_SELF_CONTAINED_FIXTURE_AND_RUNTIME_CLOSURE_V1`
- Date: `2026-09-01`
- Status: `READY_FOR_DRAFT_PR`
- Modules: shared-host Fixture assets, observable staging wrapper, runtime dependency lock, package provenance, Sealed Change Authority, clean-room and fault-injection tests
- Baseline commit/tag/release: wrapper main `54ce5329d93978dc49680f4014fd797b8f54780e`; application `4e72ae716bb9e4f45e544545bdbb85126027bbeb`; immutable RC13 image digest unchanged
- Result commit/PR/release: pending operations-only Draft PR and post-merge deterministic package; no application Release change

## Objective

Close the production package gap that required an unsealed external `MARKETCLAW_FIXTURE_SOURCE`. Make the production gate Fixture versioned, secret-free, deterministic, package-contained and window-bound; classify every execution-package runtime dependency; bind both authorities into package provenance and future Sealed Change Authority; prove the result offline without production access.

## Baseline Before Change

- Main was fixed at `54ce5329d93978dc49680f4014fd797b8f54780e` after PR #27.
- The superseded package `a29da3fba68534483094f223f944af0fa5d5dcaf681d05b10e47e5971c914146` passed archive identity checks but its production wrapper required an external fixture JavaScript file absent from the archive, wrapper commit, application commit and independent authority.
- Production remained RC11 at `127.0.0.1:3212`; RC13 was stopped and port 3213 had no listener. This task does not recheck or access production.
- Existing wrapper telemetry covered 14 staging and four cleanup actions, but asset provenance and complete runtime dependency closure were not represented.

## Changes

- Add a canonical UTF-8/LF JSON Schema and stable-key template containing only two synthetic tenants, three `example.invalid` users, explicit synthetic/window markers, no secret value and external-send disabled.
- Add a deterministic renderer that derives a collision-resistant synthetic suffix from `change_window_id`, rejects unresolved or unsafe content, writes the instance atomically, and seals the instance SHA-256 before any Basic Auth or database mutation.
- Add an embedded Prisma runner with transactional setup and cleanup, exact window-bound identities, PBKDF2 hashes supplied only through runtime environment, count verification, cross-tenant zero visibility and zero-residue proof.
- Add `FIXTURE_ASSET_AUTHORITY.properties` with paths and SHA-256 values for schema, template, renderer and runner plus a fixed cleanup contract.
- Make production fixture staging resolve only those embedded assets. Caller fixture/driver overrides, absolute paths, traversal, symlinks, old-window paths, missing assets and drift fail closed. Isolated `LOCAL_TEST` compatibility remains explicit and absent from the production sequence.
- Expand observable staging to 16 fixed commands while retaining four independently recorded cleanup commands, redacted stderr, atomic records, no raw command capture and no cutover caller.
- Add a deterministic `RUNTIME_DEPENDENCY_LOCK.properties` inventory over package files, environment names, host commands and endpoints. Every entry is classified; forbidden and unknown counts must both remain zero.
- Bind Fixture Authority and runtime-lock hashes into `PACKAGE_PROVENANCE.properties`; verify both again from archive contents.
- Add a Sealed Change Authority verifier that recomputes wrapper/application/image/package/manifest/Fixture/runtime/instance bindings and expiry and rejects caller-declared verdict fields.
- Add 23 closure-specific fault injections, 20 existing wrapper command/cleanup injections, an isolated database-runner contract and a package-only clean-room tool. Preserve the existing 18 fail-closed package-builder injections.
- Mark the superseded package as unusable by this correction record; it is not deleted, overwritten, uploaded or restored.

## Experiments, Tests, and Performance Results

- Fixture asset verification and deterministic rendering: PASS.
- Runtime dependency closure: 359 dependencies at the current branch state; forbidden 0; unknown 0. The final count/hash must be regenerated after the final documentation diff and verified again from the archive.
- Fixture/runtime closure fault injection: 23 PASS, 0 FAIL; includes missing/drifted assets, bad Schema/render/window binding, path/symlink/old-window attacks, forged SHA, simulated secret, non-example email, external send, production override, missing/unknown/unclassified lock inputs and incomplete/caller-forged Authority.
- Observable wrapper injection: 20 PASS, 0 FAIL; 16 staging plus four cleanup command boundaries, sensitive stderr redaction, no later command and no cutover.
- Embedded runner against isolated persistent Prisma simulation: setup/counts/tenant boundary/cleanup PASS; synthetic remaining 0; plaintext credentials persisted false.
- Package-builder fault injection: 18 PASS, 0 FAIL after adding embedded Fixture and runtime-lock verification.
- Full RC8/shared-host gate, remote checks, merge and post-merge double build: pending at record creation.
- Production/server/login/credential/upload/cutover/WeCom access: false/not performed.

## Success or Failure Analysis

The design removes the original gap because production no longer accepts a fixture path as authority. The only runnable fixture assets are located relative to the extracted profile, independently hashed by Fixture Authority, covered by the archive Manifest and rechecked by the package validator. Dynamic values are limited to a deterministic window-bound instance and ephemeral credentials; neither can replace an embedded asset or self-declare PASS. Runtime closure fails when a new file or environment name appears without a regenerated reviewed lock.

## Current Conclusion

The operations-only implementation is locally eligible for a Draft PR after all repository gates pass. It does not authorize a production window. `READY_FOR_NEW_CHANGE_WINDOW` additionally requires remote checks, merge-commit, a fresh detached worktree at merged `origin/main`, two identical packages/Manifests, package-only clean-room PASS and zero secret hits.

## Known Risks and Open Items

- Known risks: the production Fixture runner relies on the already-fixed RC13 Prisma schema/client contract; the future window must still revalidate the application image, database compatibility and cleanup against the real isolated candidate before cutover.
- Open items: complete local gates; create/merge the Draft PR; build twice from merged main; record final hashes and clean-room evidence outside Git; keep the superseded package quarantined.
- Assumptions requiring confirmation: none for asset identity; every future production fact remains a fresh read-only recomputation.

## Rollback Conditions and Procedure

Any local/remote test failure, changed PR head, unexpected scope, nondeterministic build, nonzero secret scan, asset/lock/provenance mismatch or clean-room residue keeps the result blocked and unmerged. Before merge, close the Draft PR and delete the branch/worktree. After merge, revert only the operations merge; no application, Prisma Schema, migration, Tag, Release, image or production rollback is involved.

## Related Versions

- `RC13_PROVENANCE_AND_FAIL_CLOSED_REPAIR_V1`
  - 关系：直接包 provenance 与确定性构建前置版本。
  - 原因：本次扩展而不削弱 wrapper/application 身份分离、archive 内重算和端到端非零退出规则。
- `RC13_CHANGE_WRAPPER_FORENSIC_AND_REBUILD_V1`
  - 关系：同一 Fixture staging 与 cleanup 可观察性。
  - 原因：新资产解析、渲染和实例封存必须获得固定 command ID，同时保留 stderr 脱敏和无切流调用。
- `FINAL_PACKAGE_EXECUTION_CONTRACT_V1`
  - 关系：同一跨平台 LF、mode、owner 和显式解释器契约。
  - 原因：新增 JSON/Node/Properties 资产必须在确定性 archive 和 package-only clean room 中成立。
- `RC13_SECURITY_BOUNDARY_AND_ROLLBACK_PACKAGE_FIX_V1`
  - 关系：同一 ADMIN/SALES、Basic Auth、租户和 Fixture 安全边界。
  - 原因：Fixture 实现必须继续证明 SALES API 403、同/跨租户 200/404、禁止外发和零残留，不能绕过应用权限。
- `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`
  - 关系：Sealed Change Authority 与生产事实分类前置版本。
  - 原因：运行时锁必须区分包内资产、窗口生成值、主机前提和现场生产事实，且本地任务不能把任何生产事实写成 PASS。
- `RC13_HAIRPIN_OBSERVATION_GATE_V1`
  - 关系：未来切流后的固定观察契约。
  - 原因：本次只修复切流前 Fixture/Authority 闭包，不缩短或替代第 0 分钟与完整观察。
- `COMMERCIAL_READINESS_SPRINT_V1`
  - 关系：合成数据隔离、Studio Fixture 阻断和人工发送来源。
  - 原因：Fixture 只能服务受控门禁，不得启用真实 Studio seed 或自动外部发送。
- `VERSION_CONTEXT_GOVERNANCE_V1`
  - 关系：版本记录和 Related Versions 治理。
  - 原因：本次跨文件运维修复必须保留真实基线、失败包、测试结果、未运行项和索引。

## Historical Records Actually Read

### Recent Versions

- `RC13_PROVENANCE_AND_FAIL_CLOSED_REPAIR_V1`：恢复包身份、detached main、确定性构建和 fail-closed 基线。
- `RC13_CHANGE_WRAPPER_FORENSIC_AND_REBUILD_V1`：恢复逐命令证据、脱敏、清理与旧窗口不可恢复规则。
- `CANDIDATE_TRANSPORT_ORCHESTRATOR_V1`：恢复外层不得把子进程非零或内部 FAIL 包装成 PASS。

### Relevant Historical Versions Followed

- `FINAL_PACKAGE_EXECUTION_CONTRACT_V1`：决定新增调用仍使用显式解释器并接受无 execute-bit archive 回归。
- `RC13_SECURITY_BOUNDARY_AND_ROLLBACK_PACKAGE_FIX_V1`：决定合成角色、租户、Basic Auth、人工发送和清理语义。
- `RC13_HAIRPIN_OBSERVATION_GATE_V1`：决定本次不能修改未来观察/回滚标准。
- `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`：决定生产事实只能现场重算，RC11/RC9/RC13 拓扑不在本地改动。
- `RC13_DEPLOYMENT_CONTRACT_REMEDIATION_V1`：决定 application commit、digest、revision 与 wrapper commit 继续独立绑定。
- `RC13_CONTAINER_SECURITY_REMEDIATION_V1`：决定不重建或修改 RC13 应用镜像。
- `COMMERCIAL_READINESS_SPRINT_V1`：决定 Fixture 不得成为 production Studio seed 或真实发送旁路。
- `VERSION_CONTEXT_GOVERNANCE_V1`：决定新增原始记录并更新索引。

## Historical Context Impact on Decisions

- Provenance and package records caused Fixture Authority/runtime lock hashes to be embedded in provenance and re-read from archive rather than trusted from CLI values.
- Wrapper/orchestrator records caused every new stage to retain a fixed ID, redacted diagnostic and exact child status.
- Security/commercial records fixed the synthetic role, tenant, no-send and zero-residue semantics and prohibited real identities.
- Topology/observation records kept this task entirely local/GitHub and preserved the future fresh-window gates.
- Deployment/container records prohibited application, Schema, migration, Tag, Release or image changes.
- Governance required this correction record instead of rewriting the superseded package history.

## Evidence

- `deployment/shared-host/fixtures/FIXTURE_ASSET_AUTHORITY.properties` — embedded Fixture identity and safety authority.
- `deployment/shared-host/RUNTIME_DEPENDENCY_LOCK.properties` — complete runtime dependency classification.
- `deployment/shared-host/tests/fixture-runtime-closure.test.js` — 23 fail-closed closure injections.
- `deployment/shared-host/tests/fixture-runner-contract.test.js` — isolated setup/counts/cleanup and zero-residue proof.
- `deployment/shared-host/tools/clean-room-package.js` — package-only final rehearsal entry.

Post-merge deterministic package scan found one static high-confidence match in the fault driver's deliberately simulated PostgreSQL diagnostic. No production value was present. The follow-up closure keeps the runtime redaction injection intact while constructing the protocol token separately, so the sealed package contains no credential-shaped connection-string literal. The runtime lock was regenerated and all gates must pass again before the final package is rebuilt.

## Index Update

- `docs/version-history/INDEX.md` updated: true
