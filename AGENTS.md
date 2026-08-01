# AGENTS.md

所有 Codex 任务必须先阅读 `docs/MARKETCLAW-CLEAN-REBUILD-CHARTER.md`。

硬性规则：

- 不得自行扩大产品范围。
- 不得恢复旧发布体系、旧认证状态机、密封链、Remote Helper 或 Command Bundle。
- 不得为了未来假设提前建设平台能力。
- 不得引入宝塔、Kubernetes、Redis、消息队列、微服务或复杂权限平台。
- 任意范围冲突必须输出 `SCOPE_CONFLICT`，并给出符合总纲的最小替代方案。
- 旧仓库只读，只能按白名单提取已经验证的业务资产。

当前唯一主线：把客户作战闭环做简单、可用、可验证、可部署、可备份、可回滚。
