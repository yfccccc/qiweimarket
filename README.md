# MarketClaw Core

MarketClaw 清爽重构版。第一阶段只做企业内部客户作战闭环：客户沙盘、沟通输入、参谋分析、建议回复、资料推荐、作战记录和沙盘同步。

## 本地命令

```bash
npm install
npm run db:generate
npm run db:migrate
npm run db:seed
npm run lint
npx tsc --noEmit
npm run build
npm run test:local-loop
npm run test:http-loop
npm run dev
```

本地运行前需提供 `DATABASE_URL` 并启动 PostgreSQL。真实 HTTP 验收使用 `127.0.0.1:3214`，覆盖三个客户的数据写入、刷新读取、应用重启持久化和简单后台维护。

临时本地体验可在非生产 `.env` 中显式设置 `AUTH_MODE="disabled"`，系统会复用现有的本地开发用户。生产环境默认要求认证，并拒绝以 `AUTH_MODE=disabled` 启动。

## 范围边界

本仓库不继承旧 Git 历史，不复制旧发布体系，不使用宝塔，不建设大平台。旧项目仅作为只读业务资产参考。

任何与 `docs/MARKETCLAW-CLEAN-REBUILD-CHARTER.md` 冲突的需求，必须先标记为 `SCOPE_CONFLICT`。
