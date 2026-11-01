# Enterprise Provisioning SOP

> 历史受控试点参考，非当前正式企业开通主流程。当前唯一流程为 [MarketClaw Master 的 SOP V1.0](../../marketclaw_master.md)。下面的手工 SQL/初始化示例不得直接用于已有原配精材或未经专门批准的新企业；优先复用现有管理界面、Tenant、账号、授权和业务资料。正式企业验收不能以测试资料替代。

适用范围：MarketClaw V1 第一批不超过 15 家企业的受控试点。仅由获授权技术人员在 Staging 或已批准的试用数据库执行；禁止在本地测试库与正式试用库之间复制客户、作战记录或 Secret。

## 当前能力边界

- `Enterprise`、`User`、`BusinessPack`、客户、资料和作战记录都按 `enterpriseId` 隔离。
- 用户角色只允许按现有 `admin`、`sales` 使用，不新增角色或权限层级。
- 每个启用用户可以保存独立 PBKDF2-SHA256 密码哈希并使用自己的邮箱登录。`MARKETCLAW_LOGIN_EMAIL` 与 `MARKETCLAW_LOGIN_PASSWORD_HASH` 仅保留为已有管理员的过渡启动凭据；新成员必须使用数据库中的独立哈希，不得共享密码。
- `prisma db seed`、`db:load-cnas-test-fixtures`、`db:load-sales-test-fixtures` 和 `auth:reset-test` 只允许本地测试，禁止用于商用试用企业。

## 1. 执行前确认

1. 记录企业全称、内部唯一企业 ID、管理员邮箱、销售邮箱、试点负责人和批准单号。
2. 确认目标数据库不是本地测试库，并已完成备份。
3. 确认候选镜像、Git SHA 和 `MARKETCLAW_RELEASE_ID` 已冻结。
4. 确认企业 ID、BusinessPack ID 和邮箱在目标数据库中均不存在。发生冲突时停止，不覆盖既有记录。
5. 所有密码哈希、Session Secret、Provider Key 由外部 Secret 管理流程提供，不写入 SQL 文件、工单正文或 Git。

## 2. 创建企业、管理员和销售账号

在受控 `psql` 会话中使用一次性变量执行。变量值先经双人复核；以下模板不包含真实企业信息：

```sql
\set enterprise_id 'approved-enterprise-id'
\set enterprise_name 'approved-enterprise-name'
\set admin_email 'approved-admin@example.invalid'
\set sales_email 'approved-sales@example.invalid'
\set admin_password_hash 'approved-admin-pbkdf2-hash'
\set sales_password_hash 'approved-sales-pbkdf2-hash'

BEGIN;

INSERT INTO "Enterprise" (id, name, "createdAt")
VALUES (:'enterprise_id', :'enterprise_name', now());

INSERT INTO "User" (id, "enterpriseId", name, email, role, "passwordHash", enabled)
VALUES
  (gen_random_uuid()::text, :'enterprise_id', '试点管理员', :'admin_email', 'admin', :'admin_password_hash', true),
  (gen_random_uuid()::text, :'enterprise_id', '试点销售', :'sales_email', 'sales', :'sales_password_hash', true);

COMMIT;
```

执行后只查询非敏感字段：

```sql
SELECT id, name FROM "Enterprise" WHERE id = :'enterprise_id';
SELECT "enterpriseId", email, role, enabled
FROM "User"
WHERE "enterpriseId" = :'enterprise_id'
ORDER BY role, email;
```

必须恰好得到一个企业、一个管理员和一个销售账号。数量或归属不一致时停止，不继续资料配置。

## 3. 权限与登录配置

1. `admin` 用于现有管理员入口，`sales` 用于客户作战流程；不得写入其他 role 值。
2. 由 Secret 管理流程为每名用户分别生成合规 PBKDF2-SHA256 密码哈希，并提供至少 32 字符的 `MARKETCLAW_SESSION_SECRET`；明文密码不得写入 SQL、日志或 Git。
3. 已有管理员可在管理入口查看本企业成员并创建 ADMIN 或 SALES；服务器始终使用当前管理员的 `enterpriseId`，页面请求不能指定目标企业。
4. 重启应用后分别验证管理员和销售账号：错误密码返回 401、连续失败触发限流、成功登录产生 HttpOnly/expiring Session、禁用账号无法登录。
5. 验证销售账号不能进入管理员页面，页面必须显示“当前账号无访问权限”；验证管理员成员列表不包含其他企业账号。

## 4. 首次资料配置

1. 为企业创建全局唯一的 BusinessPack ID，并绑定正确 `enterpriseId`。
2. 只装载经过企业确认的资料标题、说明、使用话术和状态；不得装载本地 fixture、匿名样例、其他企业资料或未经批准的案例。
3. 每个 `ArsenalItem`、`ReplyPhrase` 和客户必须同时绑定该企业与该 BusinessPack。
4. 当前仓库没有面向任意新企业的通用商用导入命令。首次装载必须使用经代码审查和双人复核的企业专属数据包；不得把 `prisma/seed.js` 或测试 fixture 当作替代。
5. 装载后核对：BusinessPack 启用、资料均为 `published`、资料数量与批准清单一致、跨企业查询结果为 0。

## 5. 验收与移交

依次完成：

1. `AUTH_MODE=required` 下登录验收。
2. 管理员入口与销售入口角色边界验收。
3. 客户输入 → AI 分析 → 回复建议 → 资料推荐 → 人工确认 → 行动记录。
4. 使用另一企业身份验证客户、资料、内容和记录均不可访问。
5. 检查作战记录无内部字段、Secret 或其他企业内容。
6. 记录企业 ID、BusinessPack ID、活动登录邮箱、Release ID、验收时间与验收人；不记录密码、哈希或 Key。

任何一步失败都保持企业未启用或禁用相关用户，修正后重新完整验收。
