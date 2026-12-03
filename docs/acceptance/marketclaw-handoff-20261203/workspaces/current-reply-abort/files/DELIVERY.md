# MarketClaw 公共按需会话候选交付

候选 Commit：d68196d7d857830f57c4aa4793bcd9a944a62aa8
直接父提交：5e21061809d6fa3991da13aae4f3cab24c148a9f
分支：codex/on-demand-conversation-engine-20261130
OAuth：5ed1512c2fe0cfa9b318f7a49d902ca52fe6f7f2 保持独立；三文件仅诊断，不表示登录已恢复。

公共调度按企业/员工/客户隔离；打开分析、使用中合并更新、关闭停止新增工作、重开核对版本。没有原配精材专属业务分支。

验证：120个不同名称的Node测试通过（含原默认npm套件105项，以及定向补充和最终受影响复验）；15/15独立React浏览器场景通过；最终TypeScript无诊断；当前源码Hash与验收清单逐项一致。浏览器SDK/HTTP、服务存储/提供方为合成替身。

真实登录验收：BLOCKED_OWNER_ACCEPTANCE_MISSING。真实自动读取：NOT_VERIFIED。没有PASS_REAL。新候选未推送、没有新CI、没有合并或部署。真实PostgreSQL领取并发、真实HTTP关闭信号传播、手机企微和正式DataZone全链路仍须验收。已有OAuth CI复用，不计作本候选CI。

生产证据：只读健康检查200 / ok / v1.4.40；当前指定绑定、许可实际生效、RSA、公钥版本、事件与历史样本、知识同步实际执行中无法观察的部分为UNOBSERVABLE。已提交给上游的模型任务没有可用取消接口，本端只阻止后续新启动并隔离结果。10分钟通知凭据过期后不能声称已读取最新会话。

## 完整修改文件清单

- [app/api/sales/current-conversation-reply/route.ts](<C:/Users/Administrator/Documents/New project 14/marketclaw-owner-auto-login/app/api/sales/current-conversation-reply/route.ts>)
- [components/wecom-sales-workspace.tsx](<C:/Users/Administrator/Documents/New project 14/marketclaw-owner-auto-login/components/wecom-sales-workspace.tsx>)
- [docs/acceptance/on-demand-conversation-20261130/browser-results.json](<C:/Users/Administrator/Documents/New project 14/marketclaw-owner-auto-login/docs/acceptance/on-demand-conversation-20261130/browser-results.json>)
- [docs/acceptance/on-demand-conversation-20261130/production-health.json](<C:/Users/Administrator/Documents/New project 14/marketclaw-owner-auto-login/docs/acceptance/on-demand-conversation-20261130/production-health.json>)
- [docs/acceptance/on-demand-conversation-20261130/typecheck-final.json](<C:/Users/Administrator/Documents/New project 14/marketclaw-owner-auto-login/docs/acceptance/on-demand-conversation-20261130/typecheck-final.json>)
- [docs/acceptance/on-demand-conversation-20261130/validation.json](<C:/Users/Administrator/Documents/New project 14/marketclaw-owner-auto-login/docs/acceptance/on-demand-conversation-20261130/validation.json>)
- [docs/version-history/2026-11-30-on-demand-conversation-engine.md](<C:/Users/Administrator/Documents/New project 14/marketclaw-owner-auto-login/docs/version-history/2026-11-30-on-demand-conversation-engine.md>)
- [docs/version-history/INDEX.md](<C:/Users/Administrator/Documents/New project 14/marketclaw-owner-auto-login/docs/version-history/INDEX.md>)
- [lib/sales/current-conversation-reply.ts](<C:/Users/Administrator/Documents/New project 14/marketclaw-owner-auto-login/lib/sales/current-conversation-reply.ts>)
- [lib/wecom/datazone-client.ts](<C:/Users/Administrator/Documents/New project 14/marketclaw-owner-auto-login/lib/wecom/datazone-client.ts>)
- [lib/wecom/datazone-knowledge.ts](<C:/Users/Administrator/Documents/New project 14/marketclaw-owner-auto-login/lib/wecom/datazone-knowledge.ts>)
- [package.json](<C:/Users/Administrator/Documents/New project 14/marketclaw-owner-auto-login/package.json>)
- [scripts/continuous-current-reply-browser.test.cjs](<C:/Users/Administrator/Documents/New project 14/marketclaw-owner-auto-login/scripts/continuous-current-reply-browser.test.cjs>)
- [scripts/current-conversation-p0.test.js](<C:/Users/Administrator/Documents/New project 14/marketclaw-owner-auto-login/scripts/current-conversation-p0.test.js>)
- [scripts/datazone-protocol.test.js](<C:/Users/Administrator/Documents/New project 14/marketclaw-owner-auto-login/scripts/datazone-protocol.test.js>)
- [scripts/datazone-rsa-registration.test.js](<C:/Users/Administrator/Documents/New project 14/marketclaw-owner-auto-login/scripts/datazone-rsa-registration.test.js>)
- [scripts/datazone-runtime-revision.test.js](<C:/Users/Administrator/Documents/New project 14/marketclaw-owner-auto-login/scripts/datazone-runtime-revision.test.js>)
- [scripts/manual-wecom-reply.test.js](<C:/Users/Administrator/Documents/New project 14/marketclaw-owner-auto-login/scripts/manual-wecom-reply.test.js>)
- [scripts/on-demand-conversation.test.js](<C:/Users/Administrator/Documents/New project 14/marketclaw-owner-auto-login/scripts/on-demand-conversation.test.js>)
- [scripts/prepare-receipt-fixture.js](<C:/Users/Administrator/Documents/New project 14/marketclaw-owner-auto-login/scripts/prepare-receipt-fixture.js>)
- [scripts/three-tier-current-reply.test.js](<C:/Users/Administrator/Documents/New project 14/marketclaw-owner-auto-login/scripts/three-tier-current-reply.test.js>)

## 本轮状态

UNIQUE_GOAL=MarketClaw全平台统一按需智能会话引擎
DEVIATION_VALUE=0
DEVIATION_STATUS=WITHIN_SCOPE
GOAL_PROGRESS=公共本地候选及合成验收完成；真实试点未完成
PROGRESS_DELTA=新增公共按需调度、通知/消息版本去重、多主体隔离及关闭取消保护
已完成=固定候选Commit、范围审计、120项Node测试、15项浏览器测试、类型检查与证据复用
BLOCKER=候选CI/全栈测试环境及真实手机验收缺失；生产执行证据权限不足
NEXT_SINGLE_ACTION=明确授权仅推送固定候选并进入现有CI/测试环境验收
AUTO_SEND=NO
PRODUCTION_CHANGE=NONE
PRODUCTION_DEPLOY_PERMISSION=NONE

依据用户提供的AGENTS.md第10节，GitHub推送属于需要当前任务明确授权的外部写入；候选已具体固定，不申请生产发布权限。
