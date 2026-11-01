# First Customer Onboarding Checklist

> 历史测试检查表，不能作为原配精材正式交付通过依据。当前企业开通流程、实际状态和真实验收要求统一见 [MarketClaw Master](../../marketclaw_master.md)；本表的旧模型版本、模拟数据与历史环境条件不得直接用于当前生产。

适用范围：第一批不超过 15 家企业的受控试点。每家企业单独保存一份脱敏验收记录；不得记录密码、API Key、Session Cookie 或真实客户完整对话。

## A. 商务与数据边界

- [ ] 企业名称、试点负责人、技术联系人和验收人已确认。
- [ ] 试点范围、支持时间、停止条件和数据处理边界已书面确认。
- [ ] 明确哪些资料可以进入系统，哪些客户数据禁止用于试点。
- [ ] 未从本地测试库复制客户、作战记录、测试账号或 fixture。
- [ ] 已确认当前 V1 每个部署只有一个活动生产登录凭据；试点人数与该限制一致。

## B. 技术初始化

- [ ] 按 `ENTERPRISE_PROVISIONING_SOP.md` 创建企业、管理员和销售记录。
- [ ] 活动登录邮箱对应正确企业、正确角色且 `enabled=true`。
- [ ] `AUTH_MODE=required`，Session Secret 与密码哈希由外部 Secret 管理提供。
- [ ] BusinessPack ID 全局唯一并绑定正确企业。
- [ ] 首次资料清单经企业确认，数量、标题、状态和 BusinessPack 归属核对一致。
- [ ] 无测试客户、匿名 Canary、本地测试资料或其他企业数据。

## C. Provider 与发布环境

- [ ] `MARKETCLAW_LLM_PROVIDER=volcengine-ark`。
- [ ] Base URL 为 `https://ark.cn-beijing.volces.com/api/v3`。
- [ ] Model 为 `doubao-seed-2-0-lite-260215`。
- [ ] `ARK_API_KEY` 已人工确认为非生产隔离测试凭据，且只存在于外部环境/Secret 管理。
- [ ] Provider health、单次 schema 调用、超时和错误处理全部通过。
- [ ] Release ID、Git SHA 和不可变镜像 digest 已记录并一致。
- [ ] app、postgres、caddy health 均通过，备份已完成。

## D. 首次业务闭环

- [ ] 使用脱敏模拟客户输入完成 AI 分析。
- [ ] 回复草稿无 actor/object/reference/Need/Arsenal 等内部字段。
- [ ] 客户明确事实未被否定或改写，待确认事项清晰。
- [ ] 资料推荐只来自本企业当前 BusinessPack，不伪造不存在资料。
- [ ] 下一步行动可执行，不包含未经确认的承诺、时间或结果。
- [ ] 人工确认后保存一条试点作战记录；未自动向客户发送消息。
- [ ] 刷新和重新登录后记录仍可读取。

## E. 安全与隔离负向验收

- [ ] 未认证 API 返回拒绝结果。
- [ ] 错误密码、过期 Session、篡改 Session 和连续登录失败均被拒绝。
- [ ] 使用另一企业上下文访问客户、资料和作战记录均被拒绝。
- [ ] 日志中没有 Secret、数据库连接串、Cookie 或客户完整内容。
- [ ] 测试 fixture 清理验证为 0，正式试用数据库没有测试数据。

## F. 移交与观察

- [ ] 技术人员已交付启动、日志、Provider 异常和回滚 SOP。
- [ ] 业务负责人知道系统只准备回复草稿，不会自动联系客户；所有内容必须人工确认后发送。
- [ ] 已约定首日、第三日和首周复盘窗口。
- [ ] 已记录 P0/P1 联系人和立即停止试点条件。
- [ ] 验收人签字确认；存在未关闭项时不得标记 Initial Commercial Ready。
