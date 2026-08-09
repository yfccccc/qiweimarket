# Local development

## 已批准的本地 PostgreSQL

当前仓库既有本地实例使用 `127.0.0.1:55432`，数据库为 `marketclaw_core`。数据目录位于仓库的 `.local-postgres/data`，该目录被 Git 忽略，不得重新 `initdb`。

5432 只代表历史、模板或 PostgreSQL 默认端口证据，不能自动视为本项目当前数据库。始终先运行：

```powershell
npm.cmd run preflight
```

Preflight 只输出脱敏目标、数据库身份、listener、BusinessPack与资料计数，不输出密码或完整连接串。

## 安全启动既有实例

先检查 55432 listener、`postmaster.pid`、PID进程和 data directory。看到 `postmaster.pid` 不能直接删除；只有证明 PID 不存在或不属于当前实例后，才可按既有配置处理陈旧文件。不得修改端口、HBA、角色或配置。

Windows 示例（路径按本机 PostgreSQL 17 安装位置确认）：

```powershell
& 'D:\tools\pgsql17\pgsql\bin\pg_ctl.exe' start -D '.\.local-postgres\data' -w
```

## 只读身份核对

连接后仅执行：`SELECT current_database();`、`SELECT current_user;`、`SELECT version();`、`SHOW port;`。期望数据库 `marketclaw_core`、端口 `55432`、PostgreSQL 17。

## 应用与回归

```powershell
npm.cmd run dev
npm.cmd run verify:marketclaw
```

`.env` 不提交，不使用 `setx`，不把 DATABASE_URL、密码、API Key 或其他 Secret 写入日志。
