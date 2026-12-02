# OAuth independent release gate — prepare only

2026-12-01，Codex。唯一目标：为固定 OAuth 候选建立独立、精确绑定的正式发布门禁。

## 固定上下文与边界

- 本地分支：`codex/oauth-diagnostics-gate-5ed1512`，从 `3e70866120f4c3d35ccb05094bdffce9c389e7fa` 创建。复用干净的 `marketclaw-baseline-516ceb2` 工作目录；无新工作树、依赖安装或本地服务。
- 门禁补丁未提交；当前 HEAD 仍是上述起点，不能将它标成包含本补丁的 workflow commit。未来运行使用 `github.workflow_sha` 记录并检出实际门禁提交。
- 业务候选固定 `5ed1512c2fe0cfa9b318f7a49d902ca52fe6f7f2`，唯一父提交固定生产基线 `5e21061809d6fa3991da13aae4f3cab24c148a9f`。
- PR119、PR117、main、业务候选及冻结的 d68196d 均不修改。未提交、推送、触发 Actions、构建镜像、发布或操作生产。

## CHANGE_SCOPE

- `.github/workflows/v1-release-gate.yml`：必填完整 `candidate_sha`；所有手动触发只接受独立分支和固定候选，并拒绝临时 self-hosted 请求；空输入不回退到 `github.sha`。`gate-policy` 检出 `GATE_WORKFLOW_SHA`，`candidate` 检出 `GATE_CANDIDATE_SHA`，均关闭凭据持久化，权限仅 `contents: read`。PR 分流与版本选择保留原行为。
- `scripts/oauth-diagnostics-release-scope.json`：独立版本 `v1.4.40-oauth-diagnostics-independent`、基线、候选和三文件精确 Blob。配置仅位于 CI 策略目录，不注入候选。
- `scripts/oauth-diagnostics-release-scope.js` 与 `.test.js`：拒绝错误 HEAD、非唯一父提交、超范围/缺失/新增/删除文件、Blob 差异和候选脏工作区；测试实际 dispatch 拒绝路径以及适配器在依赖和 Docker 前拒绝错误目录。
- `scripts/rc8-shared-host-gate.js` 与 `scripts/security-patch-contract.test.js`：仅 CI 策略副本增加 `--oauth-candidate-root`。通用 RC8 检查继续针对候选；独立范围来自策略模块，依赖与生产基线精确一致，既有负向检查及原生库回环保留。其他参数路径保留历史行为；不让候选加载不存在的独立范围配置。
- 本记录及版本索引。

所有构建提交、镜像标识、Compose 测试镜像及 authenticated build-info commit 均引用 `GATE_CANDIDATE_SHA`；`.next/BUILD_ID` 和 build-info 的 buildId 校验该 SHA 的前12位。构建上下文与依赖缓存路径均为 candidate，不包含 gate-policy。原有 Release Gate 命令保留，新增范围检查不替代业务验收。

DATABASE_CHANGE=NONE；运行时代码、权限、客户数据、生产 API、配置及密钥变更均为 NONE。流程中保留的数据库及镜像命令仅供未来另行授权的 GitHub runner 正式门禁使用，本轮没有执行。

## 验证与证据复用

- 新增门禁约束测试8组通过、0失败；实际固定候选只读校验通过，父提交、三文件 Blob 和干净状态均匹配。JavaScript语法及 `git diff --check` 通过。
- 初版使用现有 YAML 解析库检查唯一键和双 Checkout；全部66个 run 块仅作 Bash 语法检查。此证据不证明 RC8 正确候选路径通过；2026-12-02 的定向修复与验证见下。未安装依赖，未运行完整 RC8、业务测试或正式门禁。
- 已有 Run [46277815511](https://github.com/yinuocheng123-cloud/qiweimarket/actions/runs/46277815511)成功记录保持不动、不重跑；归档日志 SHA256 仍为 `0f567e5406796b1d76bd60a7391efb35972f00d5e71634789611b1be4d19d29c`。它使用独立工作流验证了固定候选，不能当作本补丁的 Actions 执行结果。
- 本补丁只证明门禁准备状态，不证明 OAuth、真实客户消息读取或三档回复恢复。没有可发布镜像，不具备生产发布资格。

## 停止与下一步

当前停止于可审阅的本地未提交补丁。2026-12-02 两处审查缺陷完成定向修复；提交、推送及运行 Actions 仍需后续明确授权，不自动进入任何后续阶段。无需生产回滚，本轮无生产变更。

## 2026-12-02：仅修复两处审查缺陷

- RC8 的独立参数先核对 `v1.4.40-oauth-diagnostics-independent`，调用原精确范围校验器确认固定候选、生产基线、唯一父提交、三文件及 Blob、工作区清洁，成功后才设置 `isOAuthDiagnosticsMode=true`。仅三处历史范围断言增加 `!isOAuthDiagnosticsMode` 条件；通用安全、拓扑、依赖、历史负向测试不变。
- 所有 workflow_dispatch 统一到 release-gate 的首个步骤；只有指定独立分支和完整固定 SHA 可继续。客户运营作业只保留原 PR 分支，防止手动触发绕行。runner 使用 ubuntu-latest，避免错误手动分支启动旧 self-hosted runner；PR 原本也使用 ubuntu-latest，其行为不变。
- 在原测试文件内替换旧手动触发断言并增加三组定向测试：24个分支/SHA组合、空输入不回退、PR 分流/runner/版本/候选选择对照、实际固定候选只读校验、错误版本及范围拒绝、三处实际旧断言在普通模式下继续执行并在 P0/已验证 OAuth 模式下排除。
- 只运行 `--test-name-pattern='^review fix:'` 的4组新增或受影响约束，4通过、0失败。使用现有固定 OAuth 工作树进行只读 Git 验证，不创建工作树、不安装依赖、不运行完整 RC8。原8项及构建证据保留，未将其当作本次新增分支覆盖。
- 本次实改4个既有补丁文件：workflow、RC8、范围测试、本记录；整体仍为原8文件。固定 HEAD 与业务候选均未改动，不暂存、不提交、不推送、不触发 Actions、不构建、不部署。修复结果不等同于真实登录、消息读取或智能回复恢复。

## Related Versions / 实际读取

- `2026-11-26-v1440-command-get-corpid.md`：最近记录，确定正式生产应用与门禁提交必须分离，继承依赖基线约束。
- `2026-11-24-yuanpei-current-reply-gate.md`：最近记录，保留原有精确范围和门禁路径，不用旧 profile 接纳新候选。
- `2026-11-24-yuanpei-rsa-registration-guard.md`：最近记录，保留原有回调和 RSA 回归要求；不改生产授权或密钥。
- PR119 原始差异、Run 46277815511 既有成功记录：固定三文件诊断候选，禁止混入工作流或重跑已有成功构建。

UNIQUE_GOAL=修复OAuth独立发布门禁两处审查缺陷；DEVIATION_VALUE=0；DEVIATION_STATUS=WITHIN_SCOPE；GOAL_PROGRESS=两处缺陷已修复并完成定向复审；PROGRESS_DELTA=关闭RC8旧范围误入及手动触发绕行；已完成=限定修复及新增约束验证；BLOCKER=后续提交推送/Actions未授权，真实业务验收未执行；NEXT_SINGLE_ACTION=取得仅提交本地门禁补丁的明确授权。
