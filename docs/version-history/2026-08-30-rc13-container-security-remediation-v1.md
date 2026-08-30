# RC13_CONTAINER_SECURITY_REMEDIATION_V1

## Metadata

- Version ID: `RC13_CONTAINER_SECURITY_REMEDIATION_V1`
- Date: `2026-08-30`
- Status: `IN_PROGRESS`
- Modules: `Dockerfile`, release image provenance, RC8 protected-scope gate, container security evidence
- Baseline commit/tag/release: `377f21e16fb4dbd945fc375c1268d019632862c1` / `v1.0.0-rc12` / `MarketClaw v1.0.0-rc12`
- Result commit/PR/release: `PENDING — local RC13 candidate validated; Draft PR review not yet complete; no RC13 Tag or Release exists`

## Objective

修复 RC12 最终生产镜像中由基础系统包和基础镜像全局 npm 工具链引入的 CRITICAL/HIGH 漏洞，同时保持 Node 主版本、`linux/amd64`、非 root 用户、端口、启动命令、应用依赖、数据库模型和业务行为不变。范围仅覆盖固定基础镜像、release-image 的同值锁定、RC8 对 `Dockerfile` 的精确授权及本版本记录；本任务不发布 RC13、不推送镜像、不部署、不访问生产或真实企业微信。

## Baseline Before Change

- 固定主线与 RC12 Tag 均指向 `377f21e16fb4dbd945fc375c1268d019632862c1`。
- 固定 RC12 镜像为 `ghcr.io/yinuocheng123-cloud/marketclaw@sha256:93cb0a3538c96c7e862ac05b854dabee2601e763af233fd837eaa4a68fbbd349`。
- RC12 Docker Scout SARIF SHA-256 为 `2E481E8630E52126FF05CC8F6DEE8A4F3F773943D87ADF382C80BE6D8D5D7C30`。
- RC12 报告包含 4 个 CRITICAL 包结果、54 个 HIGH 包结果、48 个唯一 CVE；28 个唯一 CVE 来自 Alpine/OpenSSL/musl，20 个来自基础镜像全局 npm 工具链。应用 `/app/node_modules` 未归因到 CRITICAL/HIGH。
- 所有 48 个唯一 CVE 均有修复版本；未创建安全例外、忽略项、严重级别降级或扫描绕过。
- RC12 Tag、Release 和镜像保持不可变。RC12 不作为本修复的部署对象。

## Changes

- `Dockerfile` 的 deps、builder、production-deps 与 runner 阶段统一锁定官方 `node:22.23.2-alpine3.23@sha256:46825fbbd4e996a78b7a2cdc08d75e38a5a505bdab95dcda55605359bf124bc6`。
- 在各阶段固定 `libcrypto3=3.5.8-r0`、`libssl3=3.5.8-r0` 和 `npm=11.19.1`，并清理 npm 与临时缓存。
- 增加独立 production-deps 阶段，仅以 `npm ci --omit=dev` 生成最终运行依赖；Playwright 未进入 runtime。Prisma 的生产依赖仍按 lockfile 带入其传递 TypeScript 依赖，未修改应用依赖。
- `.github/workflows/release-image.yml` 仅更新既有 `BASE_IMAGE` 为与 Dockerfile 完全一致的不可变 digest；triggers、permissions、步骤、目标、镜像名和 Tag 规则均未改变。
- `scripts/rc8-shared-host-gate.js` 仅将完整文件名 `Dockerfile` 加入精确受审集合；未增加通配符、目录授权或跳过逻辑，原 39 个断言调用、RC9 基线和失败退出语义保持不变。
- 未修改业务源码、`package.json`、lockfile、Prisma schema、migration、共享宿主部署脚本或商业化契约。

## Experiments, Tests, and Performance Results

- 仓库外基础镜像探针：Node `22.23.2`、Alpine `3.23.5`、musl、OpenSSL `3.5.8-r0`、npm `11.19.1`、用户 `1000:1000`；Docker Scout `0 CRITICAL / 0 HIGH`。
- 候选 runtime：`linux/amd64`，`uid=1000(node) gid=1000(node)`，`.env` 匹配 `0`，高置信 Secret 文件匹配 `0`，Playwright runtime 匹配 `0`。
- Docker Scout：343 个最终镜像包，`0 CRITICAL / 0 HIGH / 0 MEDIUM / 0 LOW`；未使用 VEX 抑制、CVE 例外或忽略参数。
- SBOM：已生成 Docker Scout JSON SBOM，并在仓库外证据目录保存。
- 本地门禁：`npm ci`、`npx prisma generate`、`npm run test:commercial-readiness`（3/3）、`npm run lint`、`npx next typegen`、`npx tsc --noEmit`、`npm run build` 全部 PASS。
- RC8 正向门禁 PASS；临时未授权业务文件和临时未授权根文件 `proxy.ts` 均由原 deepStrictEqual 断言以非零退出码拒绝，负向探针随后删除。
- 隔离 PostgreSQL：镜像内 `prisma migrate deploy` 应用 10/10 migration；数据库租户攻击矩阵全部拒绝跨租户写入且残留为 0。
- 隔离生产模式容器：healthcheck、生产登录和 Session、ADMIN/SALES 权限、跨租户隐藏、BattleRecord 双击抑制、Studio Fixture 阻断、人工发送边界和 6 个核心页面均 PASS；浏览器 console application errors `0`、page errors `0`。
- 重启验证：应用与数据库容器重启前后保持 `4 users / 8 customers / 10 completed migrations`，完整浏览器验收再次 PASS。
- RC12/RC13 对比：固定 RC12 digest 与本地 RC13 候选在同一隔离数据库执行同一浏览器用例，结果均 PASS，未发现关键页面和功能的非预期差异。
- 远端 CI 与 Release Gate：`PENDING — 仅在 Draft PR 创建后执行`。
- 外部依赖边界：未调用真实企业微信、生产数据库、生产服务器或真实 LLM；没有镜像 push、Tag、Release、Deployment 或生产切流。

## Success or Failure Analysis

RC12 的阻断漏洞均来自最终镜像的基础 OS 与基础镜像全局 npm 工具链，而非应用依赖。使用仍保持 Node 22 主版本的官方 Alpine 3.23 固定 digest，并精确固定已修复 OpenSSL 与 npm 版本，可在不改变业务代码或 lockfile 的前提下将最终 runtime 降至 `0 CRITICAL / 0 HIGH`。独立 production-deps 阶段同时避免把 Playwright 等开发工具复制进 runtime。musl、Prisma、OpenSSL、登录、租户隔离和浏览器验收全部实测通过，因此没有依赖兼容性推测。

## Current Conclusion

本地 RC13 容器安全候选已达到仓库既有 CRITICAL/HIGH 阻断策略，并通过完整静态门禁和隔离运行验收。该结论仅支持创建并评审容器安全 Draft PR；不代表 RC13 已发布，不授权 Tag、Release、镜像推送、生产部署或真实企业微信验证。RC12 仍保持不可变且不得因本记录被视为已修复镜像。

## Known Risks and Open Items

- Known risks: Draft PR 的远端 CI 与 Release Gate 尚待完成；真实生产宿主兼容性和真实企业微信仍未验证。
- Open items: 完成 Draft PR 远端检查；容器安全 PR 合并后另行处理共享宿主部署脚本契约，不在本任务范围内。
- Assumptions requiring confirmation: RC13 是否发布、何时部署以及生产授权均需要后续独立人工决策。

## Rollback Conditions and Procedure

若远端门禁出现确定性失败、最终候选重新扫描出现 CRITICAL/HIGH、OCI revision 不匹配、musl/Prisma/OpenSSL 兼容性失败，或实际差异超出精确白名单，则保持 Draft、不合并、不发布。最小回滚是关闭 Draft PR 并删除未合并分支；RC12 Tag、Release 和镜像无需也不得移动。仓库外临时容器、数据库、凭据和候选镜像按任务清理，原始证据报告保留。

## Related Versions

- `COMMERCIAL_READINESS_SPRINT_V1`
  - 关系：相同商业化门禁与隔离运行边界。
  - 原因：本候选必须保持 BattleRecord 重复提交防护、生产 Studio Fixture 阻断、人工发送、认证和租户隔离结论不回退。
- `VERSION_CONTEXT_GOVERNANCE_V1`
  - 关系：版本记录、索引和历史检索治理依赖。
  - 原因：本记录必须按模板声明固定基线、证据、历史缺口、未发布边界和 Related Versions。

## Historical Records Actually Read

### Recent Versions

- `COMMERCIAL_READINESS_SPRINT_V1` — `docs/version-history/2026-08-30-commercial-readiness-sprint-v1.md`：恢复商业化契约、视觉验收、权限和受控试点边界，要求本修复不得把本地候选写成生产验证。
- `VERSION_CONTEXT_GOVERNANCE_V1` — `docs/version-history/2026-08-30-version-context-governance-v1.md`：恢复版本检索、证据与历史缺口声明规则。
- 历史缺口：索引中只有 2 个原始版本记录，距离“最近 3 个”缺少 1 个；未补造 RC8、RC9 或 RC12 原始版本记录。

### Relevant Historical Versions Followed

- `COMMERCIAL_READINESS_SPRINT_V1`：因本任务需要重跑商业化 3/3、认证、租户、人工发送及浏览器边界而继续追溯。
- `VERSION_CONTEXT_GOVERNANCE_V1`：因新增版本记录和索引更新而继续追溯。
- RC8/RC9/RC12 的直接上下文通过固定 Git Tag/commit、`docs/operations/MARKETCLAW_SHARED_HOST_RC8_RUNBOOK.md`、`docs/operations/MARKETCLAW_SHARED_HOST_RC9_RUNBOOK.md`、安全策略、Release Standard、RC12 Release 和固定镜像/SARIF 交叉确认；仓库中没有对应原始版本记录。

## Historical Context Impact on Decisions

- 商业化冲刺记录要求保留生产 Fixture fail-closed、重复写入抑制、租户隔离与人工发送边界，因此容器修复未修改业务源码，并在生产模式镜像上重验这些行为。
- 版本治理记录要求不把本地测试推断为生产结论，因此状态保持 `IN_PROGRESS`，结果对象保持 `PENDING`，明确 RC13 未发布且 RC12 不可变。
- RC8/RC9 运行手册和现有门禁要求保护共享宿主范围，因此只对完整文件名 `Dockerfile` 增加精确授权，并用两项未授权负向探针确认失败语义不变。
- Dependency Security Policy 与 Release Standard 要求不使用 CVE 例外、固定镜像身份并保留可审计证据，因此采用官方 digest、完整 Scout/SBOM 和 OCI 标签核验。

## Evidence

- `C:\Users\Administrator\Documents\New project 14\marketclaw-rc12-pilot-predeploy-evidence-v1\rc13-candidate-image-scout.sarif` — RC13 候选 Docker Scout SARIF；最终 SHA-256 由仓库外 V3 Manifest 固定。
- `C:\Users\Administrator\Documents\New project 14\marketclaw-rc12-pilot-predeploy-evidence-v1\rc13-candidate-sbom.json` — RC13 候选最终 runtime SBOM；最终 SHA-256 由仓库外 V3 Manifest 固定。
- `C:\Users\Administrator\Documents\New project 14\marketclaw-rc12-pilot-predeploy-evidence-v1\MARKETCLAW_RC13_CONTAINER_SECURITY_REMEDIATION_V1.md` — 脱敏执行报告，Draft PR 完成后收口。
- `C:\Users\Administrator\Documents\New project 14\marketclaw-rc12-pilot-predeploy-evidence-v1\FINAL_PREDEPLOY_EVIDENCE_MANIFEST_V3.md` — 最终证据清单与 SHA-256，Draft PR 远端门禁完成后生成。

## Index Update

- `docs/version-history/INDEX.md` updated: `true`
