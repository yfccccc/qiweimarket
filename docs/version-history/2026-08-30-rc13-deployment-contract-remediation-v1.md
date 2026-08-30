# RC13_DEPLOYMENT_CONTRACT_REMEDIATION_V1

## Metadata

- Version ID: `RC13_DEPLOYMENT_CONTRACT_REMEDIATION_V1`
- Date: `2026-08-30`
- Status: `IN_PROGRESS`
- Modules: shared-host release identity, migration reconciliation, deployment acceptance gates
- Baseline commit/tag/release: `c2df3e754b7f627be72d30e1b2a552aa4f4b8b8b` / RC12 remains immutable / RC13 not published
- Result commit/PR/release: `PENDING — exact eight-file commit and Draft PR publication follow this local validation record; RC13 is not published`

## Objective

解除共享宿主部署契约中固定 RC8、活动示例残留 RC9，以及以数字 9/10 判断 migration 成功的风险。部署身份必须由显式 Release Tag、完整镜像 digest 和完整 Git revision 共同固定；migration 必须以不可变运行镜像中的实际名称集合为预期，并与数据库成功状态逐项一致。本版本不修改业务功能、数据模型、workflow、RC12 对象，不发布或部署 RC13。

## Baseline Before Change

- 固定主线为 `c2df3e754b7f627be72d30e1b2a552aa4f4b8b8b`，对应已合并的 PR #19 容器安全修复。
- `deployment/shared-host/scripts/deploy.sh` 仅允许 `v1.0.0-rc8`。
- 活动 `.env.example` 仍预填 `v1.0.0-rc9`。
- `health-check.sh` 以 9 条 migration 作为成功条件；两个活动远端门禁以 10 条作为成功条件。
- RC7、RC8、RC9 手册中的 migration 数量和旧版专用测试属于当时版本事实，不是当前发布默认值，必须保留原文。
- RC13 Tag、Release、镜像和生产授权均不存在。

## Changes

- 在 `deployment/shared-host/scripts/common.sh` 集中定义无默认值的 `MARKETCLAW_RELEASE_TAG`、`MARKETCLAW_IMAGE_DIGEST`、`MARKETCLAW_EXPECTED_REVISION` 校验。
- Release Tag 必须符合仓库既有 RC 格式；digest 必须是完整小写 SHA-256；revision 必须是完整小写 40 位 Git SHA。
- 应用镜像必须使用不可变引用，引用中的 digest、Registry RepoDigest、OCI version、OCI revision 必须分别与三个规范参数一致，任一不一致均 fail closed。
- 旧身份变量只允许从规范参数单向派生，不能作为后备默认值。
- `deploy.sh` 移除固定 RC8 判断，在容量、共享数据库拓扑、镜像启动和健康检查之前验证规范发布身份；原备份、Canary、边缘切流前停止点和回滚顺序保持不变。
- `.env.example` 删除 RC9 预填值，改为三个明确空占位参数。
- `health-check.sh` 先执行 Prisma migration status，再从运行镜像读取 `prisma/migrations/` 名称集合，并与数据库已成功、未回滚的名称集合逐项比较。
- 数据库出现失败、未完成、回滚、缺失或镜像之外的未来 migration 时拒绝通过；migration 数量仅写入日志，不参与成功判定。
- 两个 RC8 活动门禁改为动态集合断言，并加入身份不一致和 migration 异常的合成负向测试；未删除原断言，未扩大业务范围。

## Experiments, Tests, and Performance Results

- Focused release identity probes: `PASS` — missing and malformed parameters, mutable image references, Registry digest mismatch, OCI version mismatch and OCI revision mismatch all fail closed; the exact immutable identity passes.
- `npm ci`, Prisma generate, commercial readiness `3/3`, RC8 shared-host, shared-database acceptance, lint, type generation, TypeScript and production build: `PASS`.
- Isolated PostgreSQL migration reconciliation: `PASS` — the current 10-name set and a synthetic 11-name future set pass; missing, extra, failed, unfinished and rolled-back rows are rejected. Count is diagnostic only.
- Shell syntax, `.env.example` and Compose YAML parsing, and high-confidence Secret scan: `PASS`; optional ShellCheck was unavailable locally and no substitute result is claimed.
- Candidate image: build `PASS`, Docker Scout `0 CRITICAL / 0 HIGH`, runtime `uid=1000 gid=1000`.
- Isolated browser acceptance: an independent seven-core-route probe reported `0` console application errors and `0` page errors. The broader existing deep-browser harness timed out at its pre-existing `/wecom-sidebar/cnas-sales?t=v0111` URL-transition expectation; no product or harness file was changed to mask that observation.
- Remote CI and Release Gate: `PENDING — only after the exact eight-file commit and Draft PR exist`.
- Production and external WeCom access: `NOT PERFORMED`.

## Success or Failure Analysis

本地部署契约、安全和应用门禁通过。身份与 migration 异常均在切流前 fail closed，且未修改数据模型、业务源码、workflow 或历史版本事实。现有深浏览器 harness 的 URL-transition 超时已如实保留；独立核心路由与控制台验收通过。最终合并评审资格仍取决于 exact-eight-file Draft PR 的远端 CI 与 Release Gate。

## Current Conclusion

固定基线、精确八文件范围和全部要求的本地发布身份、动态 migration、安全及核心路由门禁成立。RC13 尚未发布、未推送镜像、未部署；远端门禁在 Draft PR 创建后执行，本记录不构成生产授权。

## Known Risks and Open Items

- Known risks: 现有深浏览器 harness 的 URL-transition 期望仍会超时；真实共享宿主和真实企业微信未验证。
- Open items: 等待 Draft PR 远端 CI 与 Release Gate 并保持 Draft；后续是否发布 RC13 需独立授权。
- Assumptions requiring confirmation: `NONE`。版本、digest 和 revision 均由调用方显式提供并由脚本验证，不使用假设值。

## Rollback Conditions and Procedure

若身份参数缺失或不一致、Registry/OCI 身份不一致、migration 状态或名称集合异常、任何静态/隔离/远端门禁失败，部署必须在边缘切流前停止。代码层最小回滚是关闭未合并 Draft PR；若未来评审后合并，则仅回退该八文件提交。回滚不得移动 RC12 对象、修改数据模型或删除历史记录。

## Related Versions

- `RC13_CONTAINER_SECURITY_REMEDIATION_V1`
  - 关系：同一 RC13 候选链的直接前置安全修复。
  - 原因：已固定新的安全运行时并确认 RC12 不可变；本次身份契约必须核对该候选未来产生的不可变镜像，而不能修改容器安全结论。
- `COMMERCIAL_READINESS_SPRINT_V1`
  - 关系：相同商业化、租户和人工发送安全边界。
  - 原因：部署契约修复不得修改业务源码、商业化三项契约、租户隔离或真实发送边界。
- `VERSION_CONTEXT_GOVERNANCE_V1`
  - 关系：版本记录、历史缺口和索引治理依赖。
  - 原因：本次跨文件部署修改必须记录真实基线、测试、风险、回滚和实际读取历史。

## Historical Records Actually Read

### Recent Versions

- `RC13_CONTAINER_SECURITY_REMEDIATION_V1`：恢复固定运行时、0 CRITICAL/HIGH 安全目标、RC12 不可变和“共享宿主契约另行处理”的明确边界。
- `COMMERCIAL_READINESS_SPRINT_V1`：恢复商业化 3/3、认证、租户隔离、人工发送及不得把本地验证写成生产结论的边界。
- `VERSION_CONTEXT_GOVERNANCE_V1`：恢复最近三条记录、Related Versions、历史缺失、证据和索引要求。

### Relevant Historical Versions Followed

- `RC13_CONTAINER_SECURITY_REMEDIATION_V1`：直接决定不得修改 Dockerfile、容器安全 workflow、业务依赖或 RC12 对象。
- `COMMERCIAL_READINESS_SPRINT_V1`：直接决定必须重跑商业化契约且不访问真实企业微信。
- `VERSION_CONTEXT_GOVERNANCE_V1`：直接决定新增本记录并更新索引。
- RC8/RC9 对应原始版本记录不存在；通过固定 Tag/commit、共享宿主 RC8/RC9 手册、V1 Release Standard 和 Deployment Profiles 交叉确认历史事实，不将这些二手材料冒充原始版本记录。

## Historical Context Impact on Decisions

- 容器安全记录要求 RC13 继续使用已验证的固定基础镜像且不移动 RC12，因此本次只处理部署身份和migration契约。
- 商业化记录要求租户、认证、Fixture、重复写入和人工发送边界不回退，因此八文件白名单不含业务源码。
- 版本治理要求不改写历史制造一致性，因此只移除当前活动默认值；RC7/RC8/RC9 的版本专用数量事实保持原文。
- 共享宿主历史手册和发布标准要求备份、Canary、原子边缘切流、失败恢复和不创建第二套可写数据库的保护保持不变。

## Evidence

- Local exact eight-file diff and required test output: `PASS`; Docker Scout SARIF contained `0` results (temporary repository-external evidence, removed after verification).
- Draft PR and remote run URLs: `PENDING`.
- Production, deployment and external WeCom evidence: `NOT APPLICABLE — not accessed`.

## Index Update

- `docs/version-history/INDEX.md` updated: `true`
