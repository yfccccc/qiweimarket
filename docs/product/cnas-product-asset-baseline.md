# MarketClaw 通用单屏作战台与 CNAS BusinessPack 资产基线

## 单一主线决定

- 唯一正式产品：MarketClaw 通用版。
- 唯一正式仓库：`C:\Users\Administrator\Documents\Codex\2026-07-31\files-mentioned-by-the-user-marketclaw\work\marketclaw-core`。
- 唯一正式本地入口：`http://127.0.0.1:3214/`。
- 唯一未来生产域名：`https://market.zhengmu.cn/`。
- CNAS 不再作为独立产品，只作为第一个 BusinessPack：`bp-cnas-sample`。

## 资产清单

本基线锁定 32 项资产，作为后续恢复和验收的产品边界。

| assetId | sourcePath | classification | migrationRecommendation |
| --- | --- | --- | --- |
| CORE_SINGLE_SCREEN_WORKBENCH | `app/wecom-sidebar/cnas-sales-assistant.tsx` | GENERAL_CORE | 抽象为 MarketClaw 通用作战台主界面 |
| CUSTOMER_SELECTOR | `app/wecom-sidebar/cnas-sales-assistant.tsx` | GENERAL_CORE | 保留客户选择交互，改为 BusinessPack 驱动 |
| CUSTOMER_CONTEXT_PANEL | `app/wecom-sidebar/cnas-sales-assistant.tsx` | GENERAL_CORE | 通用化客户背景、阶段、关注点展示 |
| QUESTION_INPUT | `app/wecom-sidebar/cnas-sales-assistant.tsx` | GENERAL_CORE | 作为通用客户问题输入区 |
| ADVISOR_ANALYSIS_PANEL | `app/wecom-sidebar/cnas-sales-assistant.tsx` | GENERAL_CORE | 恢复参谋分析信息层级 |
| THREE_REPLY_MODES | `app/wecom-sidebar/cnas-sales-assistant.tsx` | GENERAL_CORE | 保留 short/standard/detailed 机制 |
| MANUAL_EDITING_AREA | `app/wecom-sidebar/cnas-sales-assistant.tsx` | GENERAL_CORE | 恢复人工编辑闭环 |
| COPY_OR_DRAFT_BOUNDARY | `app/wecom-sidebar/cnas-sales-assistant.tsx` | GENERAL_CORE | 保留人工复制/草稿边界，不自动发送 |
| MATERIAL_RECOMMENDATION_PANEL | `app/wecom-sidebar/cnas-sales-assistant.tsx` | GENERAL_CORE | 抽象为通用武器库推荐 |
| FOLLOWUP_ADVICE_PANEL | `app/wecom-sidebar/cnas-sales-assistant.tsx` | GENERAL_CORE | 恢复下一步跟进建议 |
| ACTION_LOG_PANEL | `app/wecom-sidebar/cnas-sales-assistant.tsx` | GENERAL_CORE | 并入通用作战记录闭环 |
| CUSTOMER_SANDBOX_SYNC | `app/wecom-sidebar/visible-loop.tsx` | GENERAL_CORE | 提炼为客户沙盘与作战台联动 |
| VISIBLE_LOOP_API_CONTEXT | `app/api/visible-loop/context/route.ts` | GENERAL_CORE | 提炼为只读客户上下文接口契约 |
| VISIBLE_LOOP_RECORD_API | `app/api/visible-loop/record/route.ts` | GENERAL_CORE | 提炼作战记录保存契约 |
| ADVISOR_ANALYZE_API | `app/api/advisor/analyze/route.ts` | GENERAL_CORE | 抽象为通用参谋分析接口 |
| REPLY_DRAFT_API | `app/api/ai/reply-draft/route.ts` | GENERAL_CORE | 抽象为回复草稿生成接口 |
| REPLIES_REVIEW_CONSOLE | `app/replies/page.tsx` | GENERAL_CORE | 提取审核台账与话术候选池通用部分 |
| MANUAL_SEND_BOUNDARY_NOTICE | `app/replies/page.tsx` | GENERAL_CORE | 保留人工发送边界提示 |
| COMMERCIAL_CONFIG_STRUCTURE | `app/wecom-sidebar/commercial-config.ts` | GENERAL_CORE | 提炼为 BusinessPack 配置结构 |
| CNAS_BUSINESS_PACK_DOCUMENTS | `lib/cnas/cnas-business-assets.js` | CNAS_BUSINESS_PACK_ONLY | 保留为 `bp-cnas-sample` 资料资产 |
| CNAS_REPLY_ASSETS | `lib/cnas/cnas-business-assets.js` | CNAS_BUSINESS_PACK_ONLY | 保留为 CNAS 回复资产 |
| CNAS_BUSINESS_PACK_CUSTOMER | `lib/cnas/cnas-business-assets.js` | CNAS_BUSINESS_PACK_ONLY | 保留为 CNAS 示例客户 |
| CNAS_ACCEPTANCE_RULES | `scripts/cnas-acceptance.js` | CNAS_BUSINESS_PACK_ONLY | 保留为 CNAS 业务包验收参考 |
| CNAS_MATERIALS_PAGE | `app/cnas-materials/page.tsx` | CNAS_BUSINESS_PACK_ONLY | 迁入通用武器库的 CNAS 过滤视图 |
| CNAS_PLAYBOOK_PAGE | `app/cnas-playbook/page.tsx` | CNAS_BUSINESS_PACK_ONLY | 迁入 CNAS 业务包 SOP |
| MATERIALS_RECOMMEND_ROUTE | `app/materials/recommend/page.tsx` | GENERAL_CORE | 恢复为通用资料推荐页面 |
| LEAD_DETAIL_FLOW | `app/leads/page.tsx` | GENERAL_CORE | 提炼为客户详情/线索上下文能力 |
| OLD_TRUSTED_PREPROD_AUTH | 旧候选认证配置 | OBSOLETE_TECHNICAL | 不导入 |
| OLD_SQLITE_RUNTIME | `C:\Users\Administrator\Documents\Codex\2026-08-01\cnas-candidate-runtime` | OBSOLETE_TECHNICAL | 冻结，不导入 |
| OLD_DEPLOYMENT_SYSTEM | 旧 P4.* 发布体系 | OBSOLETE_TECHNICAL | 停止使用，不恢复 |
| REAL_ENV_OR_SECRETS | `.env` 或生产配置 | DO_NOT_IMPORT | 不得读取、复制、输出或迁移 |
| OLD_CNAS_PRODUCT_IDENTITY | 候选旧版产品身份 | DO_NOT_IMPORT | 不恢复独立 CNAS 产品，只作为 BusinessPack |

## 本轮分类纠正

- `GENERALIZE`：BusinessPack 幂等装载、存在性检查、防重复、企业和业务包隔离、字段映射、不覆盖现有数据、重复执行验收。
- `CNAS_BUSINESS_PACK_ONLY`：CNAS 资料、回复、客户、提示词、推荐规则、Playbook、行业知识和风险禁语。

## 通用核心与 CNAS 边界

通用核心只包含单屏作战台、BusinessPack 上下文、客户选择、客户上下文、问题输入、参谋分析、三档回复、人工编辑、复制、人工发送边界、资料推荐容器、下一步行动、作战记录、客户沙盘联动、通用 API 请求/响应和 PostgreSQL 持久化机制。

CNAS 专有内容只能绑定到 `bp-cnas-sample`，包括 CNAS 资料、回复模板、示例客户、阶段、风险禁语、推荐规则、Playbook 和行业知识。未加载该 BusinessPack 时，不得显示 CNAS 专有内容。

## 旧技术资产禁止导入

不得导入旧认证、旧 SQLite runtime、旧 Prisma 临时初始化、旧候选 PowerShell 启动脚本、旧发布体系、旧企业微信临时推送方案、真实 `.env`、真实密钥、生产配置或任何远端连接脚本。

## 当前占位页面处理原则

- `/` 升级为唯一通用单屏作战台。
- `/wecom-sidebar/advisor` 兼容跳转到 `/?module=advisor`。
- `/wecom-sidebar/arsenal` 兼容跳转到 `/?module=arsenal`。
- `/wecom-sidebar/customer-sandbox` 兼容跳转到 `/?module=customer`。
- `/wecom-sidebar/action-log` 兼容跳转到 `/?module=record`。
- `/wecom-sidebar/cnas-sales` 兼容跳转到 `/?businessPackId=bp-cnas-sample`。

## 后续验收标准

- 根页面就是通用单屏作战台。
- CNAS 只作为 BusinessPack 加载。
- 三档回复、人工编辑、复制、资料推荐、下一步行动和作战记录形成闭环。
- 刷新和应用重启后数据仍存在。
- `crossBusinessPackLeakage=0`。
- 当前 PostgreSQL 数据不重置，现有账号、业务数据、CNAS 资料、CNAS 回复和 CNAS 客户均保留。
- 不连接服务器，不部署生产，不引入旧发布体系。
