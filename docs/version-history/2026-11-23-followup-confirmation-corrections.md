# FOLLOWUP_CONFIRMATION_CORRECTIONS_20261123

日期 2026-11-23。基线 `18602ce`，交付至同一 Draft PR #115。涉及手工跟进、跟进草稿确认、销售客户历史和待办回查。

销售只补记本次沟通时，两个表单默认保留原动作和时间。明确选择更新或取消后才改计划。更新可只写动作，时间留空进入待安排。写入操作使用同一事务锁定客户并记录当时的计划。两个入口均用原确认标识比较请求；原样重放返回原记录，修改后重放返回 409，原记录保留。

普通智能回复和客户判断读取本企业结构化的已确认动作、实际结果、客户反馈。旧原文、AI 建议和计划仍由原业务页面读取。只对有显式人工确认标记的历史提供事实，已有历史数据无需更新。

DATABASE_CHANGE=NONE。复用客户、跟进草稿、正式记录与既有 JSON 字段。审查回退到 `18602ce` 可撤下本轮行为，已保存的客户计划和旧记录留在既有表。发布授权仍为空。

基线合成库复现空计划覆盖、旧建议进入输入、草稿改动后重试误报成功。修订后真实 Edge 主流程、两条入口计划和重试、同编号数据库回查通过。定向验证捕获模型入参，确认旧建议被剔除，实际反馈可用于判断。构建、TypeScript、默认测试和定向测试均通过。负责人验收及真实外部模型仍待确认。

## Related Versions

- [CUSTOMER_OPERATIONS_LOOP_20261122](2026-11-22-customer-operations-loop.md)，最近候选。沿用分配、同客户操作、待办和后台同记录链路。
- [YUANPEI_CUSTOMER_FOUNDATION_V1](2026-11-11-yuanpei-customer-foundation-v1.md)，近期客户权限边界。保留同企业共享浏览和本人待办归属。
- [CUSTOMER_BATCH_HANDOVER_V1](2026-11-11-customer-batch-handover-v1.md)，近期分配事务。保留并发下的负责人检查，续用管理员分配入口。
- [CONVERSATION_WRITE_AUTHORIZATION_P0](2026-11-10-conversation-write-authorization.md)，会话及租户边界。保持原会话归属及服务端身份校验。
- [CUSTOMER_OPERATIONS_MINIMAL_LOOP_V125](2026-09-27-customer-operations-minimal-loop-v125.md)，手工与草稿两条记录路径的原始提交边界。继续复用现有事务和记录结构。
- [CUSTOMER_HANDOVER_LOCAL_20261022](2026-10-22-customer-handover-local.md)及 [TODAY_BATTLE_V130](2026-09-29-today-battle-v130.md)，跟进查询和下一次待办。保留原记录人和原文，计划继续归当前负责人。
- [CUSTOMER_OPERATIONS_V1_GITHUB_DELIVERY](2026-11-09-customer-operations-github-delivery.md)及[统一交付](2026-11-09-unified-customer-release.md)，保留现有报表入口、记录、统计和导出范围。
- [SALES_FACT_CLARITY_JINGXIU](2026-10-15-sales-fact-clarity.md)及 [REPLY_FACT_FIDELITY_V1421](2026-10-16-reply-fact-fidelity.md)，历史原文和事实分开处理。验证模型输入边界，真实外部模型结果继续单独验收。

以上均打开了原始记录。[业务验收](../acceptance/2026-11-22-customer-operations-loop/README.md)附本轮结果。
