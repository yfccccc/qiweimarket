# 会话归属与销售写入权限 P0 修复验收

2026-11-10 / Codex。基线 `453b2ac5708e288ba8180fb708cd5635b0ce10af`，分支 `codex/conversation-write-authorization`。只修复、验证、提交独立PR，不部署、不更改历史归属。

## 原漏洞与服务端修复

`POST /api/conversations` 从 `requireApplicationIdentity()` 获取可信身份，但原 `lib/conversation-center.ts::ingestConversation` 找到同企业已有会话后，无owner校验就将ownerUserId改为调用者。

[修复前真实HTTP证据](before-http.json)：A创建合成会话，B先读取404，B导入201，数据库owner由A变B，B随后读取200。使用回环PostgreSQL 17与正式HTTP登录，没有生产请求。

实际应用改动只有三个文件：

- `lib/conversation-center.ts`：已有会话写入前复用requireConversation/conversationAccessWhere；更新SQL继续限制企业和销售owner；已有会话不再写owner，管理员操作也不隐式转移归属。原advisory锁保留，创建/元信息更新和分析、消息摘要、记忆、候选写入使用同一事务；分析加授权行锁；行动提取草稿也在事务内。
- `app/api/conversations/[id]/analyze/route.ts`：请求仅接受messages。
- `app/api/conversations/[id]/extract-actions/route.ts`：保留无body调用，仅接受空参数body。

导入只允许原契约字段。ownerId、ownerUserId、employeeId、userId、enterpriseId、corpId在三个写入口均拒绝，操作者和企业只取服务器登录会话。管理员企业内权限沿用原规则，未扩大到平台身份。

Conversation没有corpId/employeeId列，企业边界是enterpriseId、归属是ownerUserId。messages.senderId是沟通参与者元数据，不用于选择操作者或企业，不要求参与者就是登录员工。

扫描调用者只有导入、按ID分析、按ID提取行动三类会话写入入口；无独立批量导入/后台归属写入。数组或批量封装被整体拒绝。客户记忆/知识审核不改Conversation owner，仍用原客户授权与管理员审核。

## 修复后真实HTTP与数据库结果

[修复后证据](after-http.json)：**75项PASS**。待验应用是本轮Next生产构建、AUTH_MODE=required，五个随机合成账户通过真实 `/api/auth/login` 登录，没有替换API或Prisma。随机密码、Cookie和签名密钥只在进程内使用，未记录。

| 行为 | 销售A | 销售B | 数据证据 |
|---|---|---|---|
| 自己的导入、分析写入、查看、行动提取 | 允许 | 允许 | owner/enterprise保持 |
| 导入对方已有会话 | 404 | 404 | 拒绝前后全业务快照一致 |
| 分析/提取对方会话 | 404 | 404 | 无数据改动，无摘要泄漏 |
| 六种伪造归属字段，覆盖三个入口 | 400 | 400 | 完整行数据哈希一致 |
| 重复导入 | 允许 | 正常路径通过 | 原始归属不改变 |

额外验收：

- 管理员正常导入/分析，不接管owner；异企业销售和管理员按ID读/写/提取均404；匿名三个写入口均401。
- 批量数组/封装、非法消息拒绝，无部分写入。
- 8个并发合法/越权导入分别201/404，归属保持；并发首次导入只有一个成功、一条会话，另一销售404。
- 客户单聊/客户群正常和重复导入通过；另一销售及跨企业客户关联拒绝。
- 相同外部字符串标识在不同企业属于独立命名空间，创建独立会话不能读写另一企业记录。
- 测试库临时触发器在消息写入时抛错，新会话和已有会话元信息均完整回滚；测试函数/触发器随后移除。仓库及生产schema未动。

每次拒绝前后读取Conversation、ConversationMessageSignal、CustomerMemory、KnowledgeCandidate、SalesFollowupDraft、Customer，比较完整行SHA256、行数和归属。after-http.json保留before/after。随机fixture只在本次专属测试库；不删除历史会话。原回归脚本只清理自己的合成fixture。

## 回归与检查

| 项目 | 结果 |
|---|---|
| 会话单元/契约、OAuth、员工绑定、统一入口、身份与平台边界 | 86/86 PASS |
| 智能回复输入/上下文/错误/签名、正式跟进事实边界 | 31/31 PASS；无真实模型调用 |
| 原会话PostgreSQL回归 | 导入、回复状态、记忆、知识审核、确认跟进、TodayBattle、下次AI上下文、租户/客户/群隔离PASS |
| 原多企业数据库回归 | 客户/记录/资料隔离、跨企业拒绝PASS；原fixture残留0 |
| 客户经营契约 | PASS |
| TypeScript、lint/scope guard | PASS |
| Next生产build --webpack | PASS；同一产物运行最终75项HTTP验收 |

原测试最小适配：事务内分析函数名断言；合成客户source从null补为正常创建路径的manual，否则当前TodayBattle查询不会返回该fixture。未改TodayBattle或放宽业务断言。

## 复现和范围

使用现有依赖和专属回环数据库conversation_write_p0，先应用已有31项迁移。脚本拒绝其他数据库名、远程主机和production父进程。修复前在固定基线执行 `node scripts/conversation-write-http-acceptance.js --reproduce`；修复后完成 `npm run build -- --webpack`，执行 `npm run test:conversation-write:http`。输出before-http.json/after-http.json；baseline模式不用于修复后结果。

CI复用现有database-tenant-isolation服务，新增一个步骤创建同名专属库并用--dev运行真实HTTP矩阵；原构建、类型、租户和安全检查保持。临时应用仅监听127.0.0.1:3225，脚本结束自动停止。不安装依赖、不启动Docker、不重建正式镜像。

CHANGE_SCOPE：三个服务端文件、HTTP验收脚本、两个原测试、package测试命令、原CI一个新增步骤、证据与版本记录。DATABASE_CHANGE=NONE；无历史数据/归属修改、无权限扩大、无正式认证/企业授权/DataZone修改。

不接受以前偷偷携带的冗余归属元数据是有意安全收紧；原合法契约不变。代码revert会重新引入漏洞，不能把旧版回滚称为安全修复。固定v1.4.32制品未变、未部署；后续上线必须绑定新的审核提交/制品。

交付独立Draft PR后停止。原发布范围仍冻结，不为本PR放宽；远程CI若因旧候选身份拒绝该分支，应与本次权限和业务测试分别报告。最终提交、PR和远程状态记录在唯一Master。
