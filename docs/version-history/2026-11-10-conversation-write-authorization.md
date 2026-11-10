# CONVERSATION_WRITE_AUTHORIZATION_P0

2026-11-10 / Codex / LOCAL_REAL_HTTP_DATABASE_PASS_DRAFT_PR.

唯一目标：修复同企业销售通过导入接管他人会话。基线453b2ac5708e288ba8180fb708cd5635b0ce10af；分支codex/conversation-write-authorization。无部署、DataZone、客户归属转移或新增功能。

真实回环PostgreSQL+Next HTTP+正式登录复现：B先读404，导入A会话201，owner变B并可读取。修复沿用原读取授权，普通导入不改已有owner，管理员权限不扩大；拒绝额外归属参数；保留advisory锁、原子导入/分析、授权行锁及行动提取事务。

生产build对应75项真实HTTP PASS；86项会话/OAuth/绑定/身份与31项智能回复/跟进边界通过；原数据库业务闭环、多企业隔离、客户经营契约、lint、TypeScript及build通过。每次拒绝完整业务数据哈希/归属保持。证据：[验收报告](../acceptance/2026-11-10-conversation-write-p0/README.md)。

两个测试适配仅涉及事务内函数名、旧null来源fixture补manual，不改TodayBattle规则。现有CI数据库job新增专属库真实HTTP步骤，不重做发布流程、不放宽旧冻结范围。DATABASE_CHANGE=NONE；正式认证、员工绑定、客户历史及DataZone未改。

Related Versions / 修改前实际读取：

- 2026-11-10-v1432-deployment（原发布工具分支记录）：最近第1份，原固定制品不替换，本轮不部署。
- 2026-11-09-unified-customer-release：最近第2份，保护已验收驾驶舱/导出/入口和身份。
- 2026-11-09-customer-operations-github-delivery：最近第3份，保护完整业务与精确暂存。
- 2026-10-05-conversation-operations-center-internal-p0-v140：复用导入锁/摘要/人工确认及数据库验收，补同企业双销售缺口。
- 2026-10-05-conversation-operations-center-v01：原销售owner与企业管理员边界，不授予平台会话读写权限。
- 全系统审查报告与唯一Master：S1合成反例升级为真实HTTP/DB证据；F1/F2和资源优化不纳入。

风险与回退：额外归属参数现在400，合法参数不变；messages.senderId仅是沟通元数据。代码回退会恢复漏洞。后续发布需准确新提交和制品，不能用旧Digest宣称已修复。完成独立提交/PR后停止，不合并或自动上线。
