# RC13_HAIRPIN_OBSERVATION_GATE_V1

## Metadata

- Version ID: `RC13_HAIRPIN_OBSERVATION_GATE_V1`
- Date: `2026-08-31`
- Status: `IN_PROGRESS`
- Modules: shared-host observation decision, verified rollback entry, automated operations tests
- Baseline commit/tag/release: `4e72ae716bb9e4f45e544545bdbb85126027bbeb` / immutable `v1.0.0-rc13`
- Result commit/PR/release: `PENDING — Draft PR #21 amendment; no application image change`

## Objective

修正一次 RC13 受控切流中由服务器经公网 DNS 访问自身的单路径超时所造成的误回滚，同时保持候选直连、外部公网、认证、数据库、错误、重启及商业安全边界的原有 fail-closed 标准。修正只涉及运维判定器、执行入口、测试和说明，不改变 RC13 应用、数据库 schema、migration、Tag、Release 或镜像。

## Baseline Before Change

- RC11 在 `127.0.0.1:3212` 健康承载生产，RC9 暗槽在 `127.0.0.1:3210` 保持不变，RC13 候选端口 `3213` 已释放。
- 前次 RC13 切流前完整候选门禁通过，切流后前 10 分钟通过；第 11 分钟服务器公网 DNS 健康请求 15 秒超时，外部公网与服务器固定 SNI 同时返回 200，应用错误、5xx 和重启均为 0，随后按旧规则安全回滚 RC11。
- 当前 RC11 30 分钟基线复现 3 次仅 hairpin 路径超时；31/31 固定 SNI、31/31 外部公网及第 0/10/20/30 分钟认证、角色、核心路由与租户只读门禁通过。该证据把根因唯一分类为 `HAIRPIN_PROBE_FALSE_POSITIVE`。
- 站点既有 access log 已停更，不能从“无日志”推断失败请求未到达 Nginx；分类依赖三路径同步复现证据，不伪造日志可观察性。

## Changes

- 增加确定性观察判定器，显式区分外部公网、固定 SNI、候选直连和服务器公网 DNS hairpin。
- 单路径异常只允许一次诊断复核；当 hairpin 异常而其余三路径、候选健康、5xx 与应用错误均正常时记录 `HAIRPIN_PATH_ANOMALY` 并继续观察。
- 候选直连失败、两条独立路径失败、连续两次外部公网失败、认证/核心路由、数据库/P2037、候选健康/重启、5xx/应用错误和商业安全边界失败仍立即给出回滚动作。
- 租户隔离、跨租户泄漏、去重和人工发送边界失败不进入重试。
- 受控入口仅能调用既有 `rollback.sh`，仍要求显式回滚授权并绑定密封的 `RC11@127.0.0.1:3212`。
- 增加自动化回归测试与 RC8 门禁调用；精确更新 scope guard，不引入目录或通配授权。

## Experiments, Tests, and Performance Results

- RC11 三路径基线：31 组、60 秒间隔、30 分钟；hairpin 3 次 exit 28，固定 SNI 0 失败，外部公网 0 失败，只读门禁 4/4 PASS。
- `node deployment/shared-host/tests/observation-decision.test.js`: PASS；覆盖单 hairpin 放行、诊断恰好一次、双路径回滚、候选直连回滚、安全边界立即回滚、连续外部公网回滚和错误回滚目标拒绝。
- Shell/Node syntax 与 `git diff --check`: PASS。
- `npm run lint`: PASS；scope guard 仅增加 4 个精确 Nginx 术语例外路径，没有通配或目录授权。
- `npm run test:commercial-readiness`: PASS，3/3。
- `npm run test:rc8-shared-host`: PASS；10 项 migration 动态集合、发布身份、拓扑与新观察回归全部通过。
- `npx prisma generate`, `npx next typegen`, `npx tsc --noEmit`, `npm run build`: PASS。
- 远端 CI、Release Gate 与安全扫描：`PENDING`。
- 生产第二次候选、切流及观察：`NOT_RUN`。

## Success or Failure Analysis

三条独立成功路径与同步应用/数据库健康证据表明旧观察器把宿主 hairpin 网络异常等同于生产前门失败。新判定器只移除这一单一误报条件；所有能表明真实用户路径、候选或安全边界异常的信号仍 fail closed，且只允许一次诊断复核，因此没有把真实故障降级为警告。

## Current Conclusion

根因分类为 `HAIRPIN_PROBE_FALSE_POSITIVE`，允许进入 PR #21 的纯运维修正与远端门禁。尚未合并、启动候选、切流或完成真人企业微信验收。

## Known Risks and Open Items

- Known risks: Nginx access log 当前不可用于逐请求归因；生产观察必须保留外部公网、固定 SNI、候选直连及独立错误/重启计数。
- Open items: PR #21 推送、远端门禁与合并；固定 ops 包；新备份/恢复；完整候选验收；最多一次切流；30 分钟观察；真人企微确认。
- Assumptions requiring confirmation: 生产前必须重新确认 upstream、端口、固定镜像和数据库连接余量，不能复用本次 RC11 基线作为部署时快照。

## Rollback Conditions and Procedure

候选直连、外部公网连续失败、任意双路径、认证/路由、数据库/P2037、重启、5xx/应用错误或商业安全边界任一失败即调用既有 verified rollback，将 MarketClaw upstream 原子恢复到密封的 RC11 `3212` 并复核。hairpin 单路径异常只进行一次诊断复核；不得循环重试。

## Related Versions

- `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`
  - 关系：同一 RC13 生产拓扑、候选端口与 RC11 回滚依赖。
  - 原因：观察修正必须继续使用其密封的 3212/3210/3213 拓扑和原子回滚路径。
- `RC13_DEPLOYMENT_CONTRACT_REMEDIATION_V1`
  - 关系：固定发布身份和动态 migration 契约前置版本。
  - 原因：观察修正不能改变固定 Tag/digest/revision 或 migration 判断。
- `COMMERCIAL_READINESS_SPRINT_V1`
  - 关系：认证、租户、去重、Fixture 与人工发送边界来源。
  - 原因：这些 P0/P1 信号仍是立即回滚项，且真人企微不能由脚本代发。
- `VERSION_CONTEXT_GOVERNANCE_V1`
  - 关系：原始版本记录和证据治理依赖。
  - 原因：本次较大运维逻辑修改必须记录真实历史、未运行项和索引。

## Historical Records Actually Read

### Recent Versions

- `RC13_PRODUCTION_TOPOLOGY_BINDING_V1`：确认生产拓扑绑定、RC11 唯一回滚目标和最多一次切流。
- `RC13_DEPLOYMENT_CONTRACT_REMEDIATION_V1`：确认固定镜像身份与动态 migration 状态不能弱化。
- `RC13_CONTAINER_SECURITY_REMEDIATION_V1`：确认不可重建或移动 RC13 镜像、Tag 和 Release。

### Relevant Historical Versions Followed

- `COMMERCIAL_READINESS_SPRINT_V1`：确认租户、去重、Fixture、人工发送和真实企微边界。
- `VERSION_CONTEXT_GOVERNANCE_V1`：确认需新增原始记录、Related Versions 和索引。
- RC8/RC9/RC11 没有标准化原始版本记录；通过共享宿主 RC8/RC9 Runbook、RC13 回滚证据与固定 Git 历史交叉确认，并如实保留历史缺口。

## Historical Context Impact on Decisions

- 拓扑记录使回滚对象固定为 RC11@3212，禁止把 RC9@3210 当作候选或回滚。
- 部署契约记录使本次逻辑只消费观察证据，不改变发布身份和 migration。
- 容器安全记录禁止重建 RC13；本次 PR 保持 ops-only。
- 商业化记录把租户泄漏、重复写入与错误外发保留为不可重试的立即回滚项。
- 治理记录要求区分 `PASS`、`PENDING` 与 `NOT_RUN`，并保存仓库外基线证据。

## Evidence

- Repository-external `RC11_THREE_PATH_BASELINE.log` — SHA-256 `4790C37E050CBC1BCCF0DBB522DB7FFB3AD2F27A6A16712C273983A2D60E29A5`。
- Draft PR #21 and remote checks — `PENDING`。

## Index Update

- `docs/version-history/INDEX.md` updated: `true`
