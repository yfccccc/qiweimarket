# AGENTS.md

所有 Codex 任务必须先阅读 `docs/MARKETCLAW-CLEAN-REBUILD-CHARTER.md`。

硬性规则：

- 不得自行扩大产品范围。
- 不得恢复旧发布体系、旧认证状态机、密封链、Remote Helper 或 Command Bundle。
- 不得为了未来假设提前建设平台能力。
- 不得引入或管理宝塔、Kubernetes、Redis、消息队列、微服务或复杂权限平台。
- 生产部署只允许 `STANDARD_DEDICATED_DEPLOYMENT` 与 `SHARED_HOST_NGINX_COMPAT` 两种受控模式。
- `SHARED_HOST_NGINX_COMPAT` 仅适用于 `market.zhengmu.cn`：现有共享 Nginx 保持公网边缘入口，MarketClaw Caddy 只能绑定宿主机回环地址；不得管理其他 vhost 或 Nginx 全局配置。
- 正式部署资产必须先经过本地测试、GitHub PR 与 Release Gate；服务器不得直接修改或构建应用源码。
- 任意范围冲突必须输出 `SCOPE_CONFLICT`，并给出符合总纲的最小替代方案。
- 旧仓库只读，只能按白名单提取已经验证的业务资产。

当前唯一主线：把客户作战闭环做简单、可用、可验证、可部署、可备份、可回滚。
