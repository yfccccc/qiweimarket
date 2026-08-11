# Test Data Inventory

本清单描述自动验收实际触及的数据边界。自动回归不得把真人销售客户当作写入夹具。

| 命令 | 数据库读取 | 数据库写入 | 文件写入 | 清理与持久性 |
| --- | --- | --- | --- | --- |
| `test:cnas` | BusinessPack、8份资料、9条话术、`lead-001`绑定 | 无 | 无 | 只读 |
| `test:cnas-real-sales` | 无真实数据库；使用内存 mock | 无 | 无 | 只读 |
| `test:dify-phase6` | 无真实业务数据 | 无 | 无 | 只读；无真实HTTP |
| `test:local-loop` | 源码与结构检查 | 无 | 无 | 只读 |
| `test:product-parity` | 源码与结构检查 | 无 | 无 | 只读 |
| `test:wecom-sidebar` | 源码与适配器检查 | 无 | 无 | 只读；自动发送关闭 |
| `test:auth-mode` | 认证模式逻辑 | 无 | 无 | 只读 |
| `test:customer-context` | `lead-001`、持久测试客户 `lead-002`、跨包负向客户 `customer-deep` | 无 | 无 | 只读；验证 A/B 同包与跨包拒绝 |
| `test:business-pack-grounding` | CNAS pack、`bp-sales-sample`、两名 Sales 测试客户、同包 Arsenal/话术 | 无 | 无 | 只读；验证多意图、Sales 禁词、CNAS 回归与跨包拒绝 |
| `test:http-loop` | CNAS pack、资料、专用客户 | 仅写 `test-cnas-sales-http-loop` 及其 BattleRecord | `acceptance-artifacts/`（已忽略） | 前置清理、确定性创建、验证持久化、最终删除；同时快照确认 `lead-001` 未变化 |
| `test:fixture-isolation` | 检查专用fixture是否残留 | 无 | 无 | 只读 |
| `test:browser-smoke` | CNAS A/B、Sales A/B、各自同包资料；跨包草稿负向请求 | 无；record/draft race 使用浏览器拦截响应 | `acceptance-artifacts/`（已忽略） | 自启3215并关闭浏览器；验证两域 URL、Sales A→B→A、请求 grounding 与 stale response |
| `preflight` | 数据库身份、BusinessPack和资料计数 | 无 | 无 | 只读 |
| `verify:marketclaw` | 汇总以下 release gates | 仅 `test:http-loop` 的短生命周期 fixture | 各测试已忽略产物 | 顺序执行；每个 gate 有分类、elapsed；隔离测试端口 3215/3216/3221 必须释放，不占用人工验收 3214 |

## Fixture 规则

- `lead-001` 仅可用于稳定只读验收。
- `lead-002` 是 `bp-cnas-sample` 内明确命名的持久本地测试客户，用于人工 A → B → A Customer Context 验收；production loader 不自动生成。
- `sales-lead-001/002` 只属于 `bp-sales-sample`，用于非 CNAS 销售话术验收；不得改挂到 CNAS 或历史默认包。
- 所有自动写入客户必须使用 `test-*` 明显标识。
- 专用 fixture 只能写入本地已批准数据库，并必须在 `finally` 中确定性清理。
- 不得删除、改写或“恢复”为猜测值的真人 Action Log。
- 回归后 `test:fixture-isolation` 必须证明 fixture Customer 与 BattleRecord 均为零。

`prisma db seed`、`db:load-cnas` 和 migration 是显式维护命令，不属于自动回归，`verify:marketclaw` 禁止调用。

## Fixture registry

| 标识 | 分类 | 来源 | 允许环境 | 持久性 / 规则 |
| --- | --- | --- | --- | --- |
| `lead-001` | canonical CNAS sample customer | `lib/cnas/cnas-business-assets.js#customers` | 经批准的 BusinessPack 装载 | 稳定只读验收；自动测试不得写 |
| `lead-002` | canonical local manual-acceptance fixture | `lib/cnas/cnas-business-assets.js#testCustomers` + `prisma/cnas-test-fixtures.js` | 非 production + localhost DB + test auth | reseed 后存在；名称必须以“测试客户”开头 |
| `sales-lead-001/002` | isolated Sales manual-acceptance fixtures | `lib/sales/sales-business-assets.js#customers` + `prisma/sales-test-fixtures.js` | 非 production + localhost DB + test auth | reseed 后存在；只属于 `bp-sales-sample`；无 CNAS 领域词 |
| `sales-mat-*` | isolated Sales Arsenal fixtures | `lib/sales/sales-business-assets.js#documents` + `prisma/sales-test-fixtures.js` | 非 production + localhost DB + test auth | 只可被 Sales pack 推荐，不跨包补齐数量 |
| `customer-new/deep/risk` | historical local starter fixtures | `prisma/seed.js` | 非 production + localhost DB + test auth | `customer-deep` 仅作跨包负向身份，不可用于正向 CNAS 切换 |
| `test-cnas-sales-http-loop` | ephemeral automated fixture | `scripts/http-loop-acceptance.js` | 本地 HTTP acceptance | setup 创建，`finally` 删除 customer 与 records |
| `mat-001..008` | canonical CNAS BusinessPack assets | `lib/cnas/cnas-business-assets.js#documents` | 经批准的 BusinessPack 装载 | CNAS release 基线为 8 项 |
| `arsenal-conditions/process/risk` | historical generic local assets | `prisma/seed.js` | 本地 seed | 不属于 canonical CNAS 8项；当前本地数据库仍有历史归属，人工决定后再整理 |
| `user-test-sales/admin` | local test identities | `prisma/seed.js` / `scripts/reset-test-auth-identities.js` | 非 production + localhost DB + test auth | production 禁止创建或重置 |

## Maintenance command guards

- `prisma/seed.js` 与 `scripts/reset-test-auth-identities.js` 复用 `assertLocalTestFixtureTarget()`：production、非 localhost 数据库、非 test/disabled auth 全部拒绝。
- `prisma/cnas-test-fixtures.js` 是 `lead-002` 唯一可复现写入入口，并在写前/后校验 `lead-001` 未变化。
- `prisma/sales-test-fixtures.js` 是 `bp-sales-sample` 的唯一可复现写入入口；复用 production/远程数据库拒绝守卫，并拒绝覆盖非测试同名数据。
- `scripts/load-cnas-business-pack.js` 只装载 `customers/documents/replies`，不会读取 `testCustomers`；它仍是显式维护命令，执行前必须人工确认目标数据库。
- migration 不属于 fixture 或 release regression；本轮不得创建或执行 schema 变更。

## Test tiers

- **A. Release Gate**：`verify:marketclaw` 内的 PRECHECK、AUTH、BUSINESS PACK、CUSTOMER CONTEXT、PRODUCT MODULES、BROWSER、SECURITY / ISOLATION、BUILD。
- **B. Product Acceptance**：`test:browser-smoke`（真实四模块链路）、`test:customer-context`（身份与隔离守卫）、`test:product-parity`（信息架构/fact boundary）、`test:http-loop`（临时 fixture 持久化闭环）。
- **C. Security / Isolation**：`test:auth-mode`、`test:fixture-isolation`、`test:customer-context`、`test:wecom-sidebar`、`test:dify-phase6`。
- **D. Legacy / Diagnostic**：`check-dify-adapter-phase1/2/4` 及不在 `package.json` release scripts 中的历史排障脚本，仅在定位对应旧阶段问题时运行。

## Intentional overlap and fragile checks

- Customer identity 在 `customer-context` 做源码/数据库守卫，在 `browser-smoke` 做 URL、selected、rendered、request payload 与 A→B→A 运行态验证；这是分层而非重复 gate。
- BusinessPack 在 `cnas` 验证 canonical 8资料/9话术，在 `fixture-isolation/customer-context` 验证 test fixture 与跨包拒绝；职责不同。
- “不自动发送”同时有 `wecom-sidebar` 静态边界和 `http-loop/browser-smoke` 运行态边界；保留两层。
- `local-loop` 与 `product-parity` 仍包含历史结构字符串断言，只能作为快速诊断，不能替代浏览器 product acceptance；后续结构重构时应优先改为语义/局部定位，不以删除关键断言换绿。
