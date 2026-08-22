# Log Operations SOP

适用范围：MarketClaw V1 Docker Compose 试点环境。日志只用于运行诊断，不得包含数据库连接串、密码、Session Secret、Provider Key、客户完整对话或可复制的认证 Cookie。

## 1. 服务状态检查

在包含 `compose.yml` 的发布目录执行：

```sh
docker compose -f compose.yml config --quiet
docker compose -f compose.yml ps
docker compose -f compose.yml exec -T postgres pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB"
MARKETCLAW_HEALTH_URL="https://approved-host/" ./scripts/health-check.sh
```

确认 `app`、`postgres`、`caddy` 均为运行或 healthy，公共健康检查成功，并核对响应头 `X-MarketClaw-Release` 与批准的 Release ID 一致。

## 2. 日志位置与查看方式

V1 不依赖仓库内日志文件。应用、Caddy 和 PostgreSQL 日志写入各自容器 stdout/stderr：

```sh
docker compose -f compose.yml logs --since=30m --tail=300 app
docker compose -f compose.yml logs --since=30m --tail=300 caddy
docker compose -f compose.yml logs --since=30m --tail=300 postgres
```

仅在短时观察窗口使用：

```sh
docker compose -f compose.yml logs --since=5m --tail=200 -f app caddy
```

复制日志前先脱敏；禁止输出 `.env`、`docker compose config` 的完整展开值、请求 Authorization/Cookie、数据库 URL 或 Provider 响应原文。

## 3. 常见错误定位

| 现象 | 首查 | 安全动作 |
| --- | --- | --- |
| 应用未 healthy | `docker compose ps`、`app` 最近 300 行 | 核对启动 preflight 分类；不降低认证或 Provider 检查 |
| Caddy 502/503 | `caddy` 与 `app` 同一时间窗日志 | 核对 app health 与内部端口，不直接暴露 app 端口 |
| PostgreSQL unavailable | `pg_isready`、`postgres` 日志 | 核对容器与卷；禁止自动 restore、删卷或重新 initdb |
| 登录 401 | 活动登录邮箱、数据库 User enabled 状态 | 不打印密码哈希；确认邮箱精确一致 |
| 登录 429 | `Retry-After` 与失败来源 | 等待限流窗口，不关闭防护 |
| 登录/启动 503 | Session/Auth 配置状态 | 核对 Secret 是否由部署环境提供，不把值写入日志 |
| 客户或资料不可见 | enterpriseId、BusinessPack ID、活动登录用户 | 不通过移除企业过滤修复 |
| 企业微信回调失败 | Caddy、app 安全错误分类 | 复验签名/协议测试，不打印回调 Secret |

## 4. Provider 异常处理

1. 先运行无真实调用的配置检查，确认 Provider、Base URL、Model 和 Key 存在性；不得输出 Key：

   ```sh
   docker compose -f compose.yml exec -T app node scripts/v3-live-validation.js --config-check-only
   ```

2. 只有在 Key 已被人工确认为非生产隔离测试凭据、且获得真实调用批准后，才能执行一次 health check：

   ```sh
   docker compose -f compose.yml exec -T app npm run check:v3-provider-health -- --require-ready
   ```

3. 按安全错误分类处理：
   - `PROVIDER_AUTH_FAILED`：停止调用，复核测试凭据来源和权限。
   - `MODEL_NOT_AVAILABLE`：复核测试账号是否启用指定模型，不自动换模型。
   - `PROVIDER_TIMEOUT`：保留 20 秒边界，检查网络和 Provider 状态，不无限重试。
   - `PROVIDER_UNAVAILABLE`：停止真实业务试用，保持 fail-closed，等待恢复。
   - `INVALID_PROVIDER_RESPONSE`：停止使用该输出，保留脱敏错误分类并复验 schema。

4. Provider 故障不得通过切回 legacy Dify、关闭 schema、扩大超时或绕过输出 formatter 处理。

## 5. 升级与回滚

- 认证绕过、跨企业泄漏、数据库异常写入或持续 Provider 故障立即停止试点。
- 应用回滚只切换到上一个已批准的不可变镜像；不得在服务器改源码或现场 build。
- 数据库 restore 是独立高风险操作，仅在已批准的数据/schema恢复场景执行；应用回滚不自动 restore。
- 回滚后重新检查公共 health、登录、企业隔离、企微协议和数据库只读状态。
