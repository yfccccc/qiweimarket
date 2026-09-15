# ADMIN_CONSOLE_V112

- 日期：2026-09-15
- 状态：IMPLEMENTED_LOCAL_CHECKS_PASS_BROWSER_ACCEPTANCE_PENDING
- 分支：`codex/admin-console-v1.1.2`
- 基线：`1525c6b`，开始时工作区干净
- 模块：管理路由、组件、局部样式、现有后台 GET 的只读身份与统计展示

## 目标与实施

负责人明确将生产知识闭环人工验收与 UI 分支开发解耦。保留生产 v1.1.1，在现有本地工作区独立分支拆出概览、成员、知识库、销售资料四页，共享侧边导航和服务端会话企业身份条。原后台 GET 增加受会话租户限制的 BusinessPack 与知识聚合展示。写接口、schema、认证、检索、租户隔离与销售核心逻辑不变，不增加企微功能。

## 结果与限制

最终构建/TypeScript、后台 GET 两租户模拟验证、实际 React 组件合成上下文渲染、原知识库、Fast Sales 六场景、认证、范围检查通过。本地健康 200，未登录管理路由 307，后台接口 401。已生成明确标注、不可提交表单的独立静态预览。

浏览器控制连接返回 `nodeRepl.fetch request failed`。未完成真实浏览器交互、视觉、键盘、屏宽验收，未连接本地或生产数据库，未把模拟测试作为生产或负责人验收。正式发布仍为 `BLOCKED_OWNER_ACCEPTANCE_MISSING`，该状态不撤销任何此前生产结论。此次没有部署或生产改动。

详见 [验收记录](../acceptance/2026-09-15-admin-console-v112.md)。

## 实际读取的最近记录与 Related Versions

- `ENTERPRISE_KNOWLEDGE_MVP_V1`（2026-09-15）：相同知识上传/展示模块。保留现有服务开关、最近 50 份、256KB、TXT/MD、服务端 tenant、引用与去重语义；不扩展删除或来源字段。
- `WECOM_THIRD_PARTY_FIRST_AUTH_V1`（2026-09-14）：最近权限/会话基线。本轮复用原管理员权限，既有企微接口不动，成员页只呈现本轮要求的账号管理。
- `SALES_ASSISTANT_POLISH_V1`（2026-09-12）：最近销售产品基线。本轮不改销售输出或核心交互，仅管理页会话导航样式分开处理。
- 继续读取 `MAIN_ALIGNED_SALES_WORKSPACE_CANDIDATE_V1`（2026-09-07）：直接相关的销售与租户边界，保留客户切换、人工发送和企业身份来源，不恢复旧产品模块。
- 前序已读取 `YUANPEI_KNOWLEDGE_CONFIGURATION_ACCEPTANCE_V1` 及原验收报告：其 PASS 属于独立本地 QA，不能用于代替本轮未明确的正式生产知识闭环结论。

本轮未追溯无关部署、恢复和历史基础设施记录；没有重走首次上线过程。

## 原因、风险、撤销与停止条件

以共用 shell 和现有接口拆分页面即可达到本轮最小范围，没有引入新设计系统或数据层。来源与数量展示遵循现有模型能力：文本/TXT 合并显示、知识总数独立聚合、成员沿用原占位过滤。

风险为待完成真实交互与负责人预览；静态预览只说明实际组件可以渲染，不能证明浏览器布局或持久化通过。撤销候选只需审阅并撤销本分支 UI/只读展示差异；生产没有需要回滚的改动，不删除现有数据、镜像或 N-1。

停止条件：本地实现与可执行检查已完成并如实记录限制后停止；不推送、不发布、不部署。单一下一步为负责人候选界面验收。

## 2026-09-15 发布前 UI 收口

- 仅调整当前四页面结构中的展示：企业知识库称谓统一（含失败提示），企业信息卡移除重复 BusinessPack/状态，企业名弱化；AI 卡压缩为小字号状态和检查时间。
- 企业知识库卡增加主操作“管理知识库 →”。快捷入口精简为“上传企业知识”“新增销售成员”“进入销售助手”；前两项定位既有表单，成员默认 sales 的既有逻辑不变。
- 顶部身份条、左侧导航、两列桌面概览及四页面结构保留；正式应用源码不存在“独立静态预览/不可提交表单”。仅测试生成的独立预览继续标注示例性质，不被正式路由引用。
- 本轮应用改动文件：app/admin/page.tsx、app/admin/admin.css、app/admin/members/page.tsx、components/admin-knowledge-panel.tsx、app/api/admin/knowledge/route.ts（仅两条错误文案）。另更新 scripts/admin-console-render-preview.js 的锚点链接映射、预览产物及本记录。
- 最终 npm run build（含 TypeScript）PASS，组件渲染 PASS，知识库原有合约 PASS，三个快捷入口/锚点/工程提示检查 PASS，git diff --check PASS。真实浏览器人工视觉验收仍待完成，本轮没有以自动检查代替负责人验收。
- UI_POLISH_STATUS=IMPLEMENTED_LOCAL_CHECKS_PASS；BUILD_STATUS=PASS；PRODUCTION_CHANGED=false。没有业务逻辑、数据库、检索、认证改动或部署。

## 负责人视觉验收更新

负责人已明确回复“视觉通过”，并在正式发布准备授权中再次确认 UI_VISUAL_ACCEPTANCE=PASS。此前视觉待确认记录为历史状态，现已解除；固定正式制品验收须另行完成。本轮后续允许有条件 push、PR、CI、merge、正式镜像构建及独立验收，仍禁止生产部署。
