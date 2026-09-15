# v1.1.2 电脑版管理后台本地改版

- 分支：`codex/admin-console-v1.1.2`
- 基线：`1525c6b`（本地 v1.1.1 发布工作区，开始时干净）
- 范围：仅后台路由、组件、样式、文案、只读数据展示，以及会话导航在管理页的位置。
- 负责人明确调整策略：生产知识闭环人工验收不再阻塞独立 UI 开发。本文不将未明确的生产结果标记 PASS。

## 结果

```text
ADMIN_REDESIGN_STATUS=IMPLEMENTED_LOCAL_CHECKS_PASS_BROWSER_ACCEPTANCE_PENDING
ENTERPRISE_OVERVIEW=PASS_COMPONENT_RENDER
MEMBER_PAGE=PASS_COMPONENT_RENDER
KNOWLEDGE_PAGE=PASS_COMPONENT_RENDER
SALES_MATERIAL_PAGE=PASS_COMPONENT_RENDER_ALL_FOUR_GROUPS
ENTERPRISE_IDENTITY_BANNER=PASS_SESSION_SCOPED_API_AND_COMPONENT_RENDER
CORE_FLOW_REGRESSION=PASS_OFFLINE_CONTRACTS_REAL_BROWSER_PENDING
TENANT_ISOLATION=PASS_MOCKED_API_AND_KNOWLEDGE_CONTRACTS
BUILD_STATUS=PASS
TYPESCRIPT=PASS
LOCAL_HEALTH=PASS
PRODUCTION_CHANGED=false
OWNER_ACCEPTANCE=BLOCKED_OWNER_ACCEPTANCE_MISSING
BLOCKER=BROWSER_CONTROL_CONNECTION_FAILED_FOR_INTERACTIVE_AND_VISUAL_ACCEPTANCE
NEXT_SINGLE_ACTION=负责人查看独立预览并完成候选界面人工验收
```

## 用户可见改动

- `/admin`：企业概览，展示企业、BusinessPack、AI 配置健康状态、成员数量、知识总数、最近上传时间和快捷入口；不放编辑表单。
- `/admin/members`：新增成员与成员表格，保留姓名、邮箱账号、角色和初始密码；列表显示角色、启用状态及次级 UserId。按本轮范围移除企微绑定表单，原企微接口不变。
- `/admin/knowledge`：独立知识库，复用原上传接口，支持文字、TXT、MD；列表显示名称、来源类型、大小、上传时间和导入状态，有加载、错误、空状态。不增加删除或版本功能。
- `/admin/materials`：销售资料，通过四个分类切换维护原武器库、话术、阶段、动作的新增、名称保存、启停。
- 共用左侧导航及顶部粘性企业身份区域。身份来自原 `/api/admin` 的 `requireAdminIdentity()`；当前企业名称来自其 `enterpriseName`，BusinessPack 查询被 `identity.enterpriseId` 限定。前端未发送 enterpriseId。
- 销售工作台、认证模块、数据模型、知识检索、租户隔离及所有写入接口保持不变。原销售端“管理”仍指向 `/admin`，后台有“返回销售助手”。

## 验证证据与边界

| 检查 | 结果 | 范围 |
| --- | --- | --- |
| `npm run build` | PASS | 最终功能代码构建，包含全部新增路由，内置 TypeScript 检查通过 |
| `node node_modules/typescript/bin/tsc --noEmit` | PASS | 初次实现类型检查；最终构建再次通过类型检查 |
| `node scripts/admin-console-acceptance.js` | PASS | 实际 GET 处理器 + 模拟数据库；两租户身份、资料统计、伪造租户参数、销售权限、知识开关 |
| `node scripts/admin-console-render-preview.js` | PASS | 实际 React 组件 + 合成上下文；四页面及四类资料，另一企业身份替换，知识关闭状态 |
| `node scripts/knowledge-mvp-acceptance.js` | PASS | 内存仓库/模拟 HTTP 的上传、检索、引用、去重、跨租户、上限；不是生产数据库验收 |
| `node scripts/fast-sales-mode-acceptance.js` | PASS | 六类销售场景及守卫；未调用真实供应商 |
| `node scripts/v1-auth-boundary-acceptance.js` | PASS | 原认证签名、篡改、过期、密码及限流合约 |
| `node scripts/scope-guard.js` | PASS | 仓库既有 indexed-only 检查；新增文件另经差异审阅 |
| 本地构建 HTTP | PASS | `127.0.0.1:3221/api/health` 200；四管理路由无会话时 307 到登录；后台 API 无会话 401 |
| 预览 HTTP | PASS | `127.0.0.1:3222` 七个静态页面 200 |
| `git diff --check` | PASS | 无差异格式错误 |
| 真实浏览器交互、视觉、键盘及各屏宽 | NOT RUN | 控制工具返回 `nodeRepl.fetch request failed`，没有冒充完成 |

未连接本地或生产数据库，未执行迁移，未重新执行生产/固定制品隔离验收。真实账号创建、资料保存、上传刷新和销售往返的候选浏览器回归仍待完成。上表自动检查不替代负责人验收。

## 现有能力的显示限制

- 粘贴文字和 TXT 在原模型中均为 `type=text`，无法追溯区分，列表如实显示“文本 / TXT”；MD 独立显示。没有为此扩展模型。
- 知识列表沿用最近 50 份上限；概览使用按当前企业聚合的总数，避免把列表长度误当总数。模型没有更新时间字段，最近更新显示最近上传时间。
- 成员和销售资料沿用原接口对测试占位数据的过滤；概览成员数量与当前可见列表一致。
- AI 状态沿用已有运行配置诊断，不声明完成远程模型在线探测。
- BusinessPack 沿用已有新增资料接口的默认选择方式：当前企业中启用的业务包，按 id 排序取首个；不新增客户端业务包或租户选择。

## 预览、资源与下一步

- 独立静态预览：`http://127.0.0.1:3222`。HTML 由实际组件渲染，使用明确标注的合成示例资料，表单禁用，不连接生产。左侧导航可切换页面；销售资料各模块有预览链接。
- 预览源文件及结果：`docs/acceptance/admin-console-v112-preview/`。未引入依赖、复制仓库或创建数据库。
- 只读静态预览服务保留供本次负责人审阅，绑定 `127.0.0.1`；审阅完成后可停止。健康检查用的 3221 构建服务检查后停止。构建缓存沿用本工作区 `.next`，未清理其他资产。
- 没有 GitHub 推送、提交、合并、版本标签或发布；当前生产 v1.1.1 保持不变。
- 单一下一步：负责人查看预览，后续在恢复浏览器连接与独立数据环境后完成候选真实交互验收。本任务不部署 v1.1.2。

## Changed files / New routes

应用文件：`app/admin/page.tsx`、`app/admin/layout.tsx`、`app/admin/admin.css`、`app/admin/members/page.tsx`、`app/admin/knowledge/page.tsx`、`app/admin/materials/page.tsx`、`components/admin/admin-shell.tsx`、`components/admin-knowledge-panel.tsx`、`components/session-actions.tsx`、`app/api/admin/route.ts`。

检查与记录：`scripts/admin-console-acceptance.js`、`scripts/admin-console-render-preview.js`、本文、预览目录、版本记录及索引。工作区外层生产验收记录同步更新执行策略。

新增路由：`/admin/members`、`/admin/knowledge`、`/admin/materials`。`/admin` 改为概览；没有新增写接口。

## 2026-09-15 发布前 UI 收口

- 仅调整当前四页面结构中的展示：企业知识库称谓统一（含失败提示），企业信息卡移除重复 BusinessPack/状态，企业名弱化；AI 卡压缩为小字号状态和检查时间。
- 企业知识库卡增加主操作“管理知识库 →”。快捷入口精简为“上传企业知识”“新增销售成员”“进入销售助手”；前两项定位既有表单，成员默认 sales 的既有逻辑不变。
- 顶部身份条、左侧导航、两列桌面概览及四页面结构保留；正式应用源码不存在“独立静态预览/不可提交表单”。仅测试生成的独立预览继续标注示例性质，不被正式路由引用。
- 本轮应用改动文件：app/admin/page.tsx、app/admin/admin.css、app/admin/members/page.tsx、components/admin-knowledge-panel.tsx、app/api/admin/knowledge/route.ts（仅两条错误文案）。另更新 scripts/admin-console-render-preview.js 的锚点链接映射、预览产物及本记录。
- 最终 npm run build（含 TypeScript）PASS，组件渲染 PASS，知识库原有合约 PASS，三个快捷入口/锚点/工程提示检查 PASS，git diff --check PASS。真实浏览器人工视觉验收仍待完成，本轮没有以自动检查代替负责人验收。
- UI_POLISH_STATUS=IMPLEMENTED_LOCAL_CHECKS_PASS；BUILD_STATUS=PASS；PRODUCTION_CHANGED=false。没有业务逻辑、数据库、检索、认证改动或部署。

## 负责人视觉验收更新

负责人已明确回复“视觉通过”，并在正式发布准备授权中再次确认 UI_VISUAL_ACCEPTANCE=PASS。此前视觉待确认记录为历史状态，现已解除；固定正式制品验收须另行完成。本轮后续允许有条件 push、PR、CI、merge、正式镜像构建及独立验收，仍禁止生产部署。
