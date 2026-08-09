# BusinessPack Contract

MarketClaw Core 只实现一套客户作战闭环：Sales Reasoning → BusinessPack → Customer Context → Advisor / Arsenal / Customer Sandbox / Action Log。新增业务不得复制 `battle-store`、Advisor、侧边栏或记录系统。

## Identity

每个 BusinessPack 至少包含稳定的 `id`、面向用户的 `name`、所属 `enterpriseId` 和 `enabled` 状态。描述可放在受控业务资产或维护文档中；当前 schema 不为此新增 migration。

## Customer binding

Customer 必须同时绑定 `enterpriseId` 与 `businessPackId`。服务端读取客户时必须同时校验企业与业务包，不能信任浏览器传入的包身份。

## Arsenal

资料必须属于当前企业和 BusinessPack，并处于 `published` 状态。资料的 `title`、`category`、`description`、`script` 与现有 `contentJson` 是当前可用的检索元数据。Sales Signal 只在当前包的候选集内评分。

## ReplyPhrase

话术必须绑定当前企业与 BusinessPack，且 `enabled=true`。话术用于补充行业表达，不得覆盖人工确认、事实边界或自动发送禁令。

## Advisor context

通用层提供六类可组合 Sales Signal、客户关注点、策略结构、回复草稿和下一动作。行业事实来自 Customer 字段、ReplyPhrase 与 Arsenal 元数据。CNAS、CMA、具体检测领域、行业角色和资料名称均属于包上下文。

## Isolation

所有 Customer、Arsenal、ReplyPhrase 与 BattleRecord 查询必须带可信 `enterpriseId/businessPackId` 边界。客户端提交的资料ID在保存前必须由服务端重新按当前包过滤。

## Document ranking

排序模型是 `Sales Signal × BusinessPack Asset Metadata → relevance score`。核心代码不得依赖固定文件名或固定资料ID；允许通过包内标题、分类、说明、话术和内容元数据表达相关性。

## Fallback

没有明确信号时，系统应明确提示销售人工确认，并使用当前包内常用资料排序。资料不足时返回已有资料和人工搜索入口，不得跨包补齐，也不得伪造行业事实。

## Minimum acceptance

新增 BusinessPack 必须通过：pack存在、客户绑定、资料计数、话术计数、Advisor使用包上下文、资料排序、generic fallback、跨包零泄漏、人工确认、无外部自动发送。可复用 `docs/architecture/business-pack-acceptance-template.md`。

## Safety

系统只能生成、编辑、复制或准备本页草稿。销售回到实际沟通渠道人工发送并确认后，才允许写入 Action Log。BusinessPack 不得启用自动发送或绕过人工确认。
