# CUSTOMER_OPERATIONS_LOOP_20261122

日期 2026-11-22。状态为独立开发候选。涉及企业阶段、客户分配入口、销售工作区、正式跟进及报表。

目标是企业管理员分配无主客户，销售从本人待办进入同一客户使用资料和回复，人工确认实际沟通及下一次计划，后台读取同一条记录。

开发基线 `717ca010aa02269d3c1d48fcc4e9c3d060800a22`。生产认证会话报告 `v1.4.33 / 54d0bf8`。PR #113、#114 和独立企微单人试点保持各自版本。

统一有效阶段的读取、排序和历史名称解析。普通销售回复排除冲突的旧规则副本。复用管理员分配队列，说明本人待办与企业共享档案的范围。草稿按成员和客户隔离。事务同次保存实际动作、客户反馈、跟进人及下一步动作、负责人和时间。相同确认标识重放原记录，缺时间明确列为待补计划，疑义旧记录保留给管理员复核。

DATABASE_CHANGE=NONE。回退应用提交即可撤下本轮行为，正式记录、原文和客户计划继续存在于原表。旧版报表会继续使用旧统计口径。

[生产只读核对、知识比较和客户清单](../acceptance/2026-11-22-customer-operations-loop/production-review.md)

## Related Versions

- [YUANPEI_CUSTOMER_FOUNDATION_V1](2026-11-11-yuanpei-customer-foundation-v1.md)，最近记录。保留企业共享浏览、本人负责待办和企微身份限制。
- [CUSTOMER_BATCH_HANDOVER_V1](2026-11-11-customer-batch-handover-v1.md)，最近记录。复用原分配事务、预览及交接历史。
- [CONVERSATION_WRITE_AUTHORIZATION_P0](2026-11-10-conversation-write-authorization.md)，最近记录。保留服务端及跨企业权限检查。
- [CUSTOMER_OPERATIONS_V1_GITHUB_DELIVERY](2026-11-09-customer-operations-github-delivery.md)，追溯驾驶舱和正式记录，保留记录人、分页和导出。
- [KNOWLEDGE_RELEVANCE_RANKING_V1421](2026-10-16-knowledge-relevance-ranking.md)，追溯检索。保留租户限制及通常检索的结果评分和引用。
