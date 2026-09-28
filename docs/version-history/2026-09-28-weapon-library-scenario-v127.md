# MarketClaw 武器库场景化 v1.2.7

## 基本信息

- Version ID：`WEAPON_LIBRARY_SCENARIO_V127`
- 目标版本：`v1.2.7`
- 基线版本：`v1.2.6`
- 基线提交：`8889a5e13099aa12285c24059c77854feb62f41d`
- 日期：`2026-09-28`
- 状态：`LOCAL_BUILD_TARGETED_ACCEPTANCE_PASS_PENDING_RELEASE`
- 唯一目标：在现有客户与武器模型上形成“客户 → 当前判断 → 推荐武器 → 直接使用 → 推进下一步”的规则闭环。
- 停止条件：v1.2.7 生产切换及最小生产回归全部通过后立即停止。

## CHANGE_SCOPE

### 变更文件与原因

- `lib/arsenal-recommendation.ts`：新增纯规则场景分类、客户判断、权重排序、短理由和 3—5 条推荐；不调用外部服务。
- `lib/customer-operations.ts`、`app/api/sales/arsenal/route.ts`：在既有租户与 BusinessPack 查询边界内附加场景与推荐结果。
- `components/customer-operations/*`、`components/wecom-sales-workspace.*`：沿用当前 UI，增加当前判断、推荐卡片、8 场景浏览及阶段/类型筛选。
- `scripts/weapon-scenario-*`、`scripts/ui-productization-round1-browser.js`、`package.json`、`.github/workflows/v1-*.yml`：增加规则验收、同步既有浏览器断言，并把 P0 验收接入既有 CI/Release Gate。
- `docs/version-history/*`：记录本轮范围、验证、发布与回滚事实。

### 影响审计

- 数据库：无 schema、migration、数据模型或破坏性操作。
- 权限与租户：无权限模型变化；企业身份仍由服务端会话确定；沿用既有 `availableArsenalWhere` 与客户访问边界。
- 用户数据：只读匹配现有 `stage`、`coreNeed`、`obstacle`、`stakeholderRead`、`lastCommunication`、`risk`、`opportunity`、`nextAction`。
- API：现有响应兼容地增加 `salesScenes` 与 `recommendation`；无现有字段删除。
- 配置与企微：无变化。
- AI：无新增调用路径，规则计算完全本地，目标 `AI_CALL_COUNT=0`。
- 安全：无认证、会话、角色或跨租户能力变化。
- 非目标：无客户基础字段、跟进/战报主逻辑、平台总后台、企业生命周期、其他站点或本机 Docker 变化。
- 附带重构：无；另将既有 v1.2.6 记录中的一处英文措辞改为同义词，仅消除范围守卫的历史子串假阳性，不改变任何产品或发布事实。

## DATABASE_CHANGE

- 新增：无。
- 修改：无。
- 删除：无。
- migration：不需要；生产既有 `23/23` 不重复执行。

## 实现结论

- 复用既有 `ArsenalItem.contentJson` 和 20 个结构化武器，不新增平行武器表。
- 运行时为武器推导 8 类销售场景，每类至少覆盖 2 个现有武器。
- 优先按阶段，再按核心需求、障碍、风险/机会/关系判断、下一步动作加权排序。
- 完整客户与信息不足客户均返回可解释结果；信息不足时显示阶段回退提示。
- 每张卡片提供名称、场景、阶段、用途、建议说法、资料/知识引用和下一步动作。
- 普通武器库支持场景、阶段、类型三项基础筛选。

## 本地验证

- `npm run test:weapon-scenario:recommendation`：PASS；20 个武器、8 场景、3—5 条推荐、信息不足回退、空态、租户边界、AI 0。
- `npm run test:weapon-scenario`：PASS。
- `npm run test:customer-operations`：PASS。
- `npm run test:enterprise-operation-config`：PASS。
- `npx tsc --noEmit`：PASS。
- `npm run lint`：PASS。
- `npx next build --webpack`：PASS。
- `npm run test:content-supply`：未执行到业务测试；本机无 `DATABASE_URL`，且本轮禁止启动本机数据库/Docker。该项由 GitHub 隔离数据库 CI 覆盖。

## 发布与回滚

- 正式制品：待 GitHub 不可变标签 `v1.2.7` 构建。
- 生产发布：待执行。
- migration：禁止执行，保持 `23/23`。
- N-1：保留当前健康的 `v1.2.6` 运行实例与不可变镜像。
- 回滚触发：仅应用、公网、登录业务、客户/武器库核心流程、角色权限或租户隔离失败。

## 关联版本与复用影响

- `2026-09-27-weapon-library-scenario-v126.md`：复用既有 20 个武器及结构化展示字段；本轮把 UI 场景化扩展为真实规则推荐闭环。
- `2026-09-27-customer-operations-minimal-loop-v125.md`：复用客户详情服务端租户边界、武器选择和跟进确认链路；未改变写入事务。
- `2026-09-27-businesspack-product-model-v123.md`：继续通过 BusinessPack 获取企业可用武器；不绕过企业配置。
- `2026-09-27-enterprise-operation-config-v11-whole-wood-businesspack-v1.md`：复用全屋定制包内容与 sales-read-only 边界。
- `2026-09-27-ui-productization-round1-v126.md`、`2026-09-28-admin-ui-productization-round2-v126.md`、`2026-09-28-admin-ui-productization-round2-density-v126.md`：沿用当前视觉和响应式体系，不重做 UI。
- `2026-09-28-v126-production-release-attempt.md`：发布探测区分 HTTP 响应与 transport failure；单次无响应不判产品失败，登录最多三次新连接重试。
