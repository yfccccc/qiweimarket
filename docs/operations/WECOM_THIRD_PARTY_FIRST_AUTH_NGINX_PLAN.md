# 企业微信第三方应用首测：Basic Auth 最小调整方案

状态：仅本地方案；未修改生产 Nginx。

生产仍保留站点级 `Basic realm="Maxia Internal Test"`。在部署并轮换凭据后，只对以下第三方应用必需入口跳过 Nginx Basic Auth；应用自身会继续执行回调签名、OAuth state、MarketClaw session 和角色校验：

- `/api/wecom/events`：企业微信数据回调，使用消息签名与 AES 接收方校验。
- `/api/wecom/command`：SuiteTicket 和授权生命周期指令回调，使用消息签名与 AES 接收方校验。
- `/api/wecom/install`、`/api/wecom/install/callback`：管理员授权安装及一次性 state 回调。
- `/wecom`、`/wecom/status`、`/api/wecom/oauth/start`、`/api/wecom/oauth/callback`：员工企业微信免登入口。
- `/wecom-sidebar/` 下页面、`/customers/new`：企业微信内正式业务入口；必须持有 MarketClaw session。
- `/api/wecom/js-sdk-signature`：JS-SDK 签名；必须持有 MarketClaw session 和当前企业的有效企微员工绑定。
- `/api/channel/wecom-context`：把 JS-SDK 返回的外部联系人限定在当前企业内解析。
- `/api/customers`、`/api/customers/` 下资源：未匹配客户的人工创建、选择与当前客户读取；必须持有 MarketClaw session 并执行租户校验。
- `/api/state`、`/api/battle/analyze`、`/api/battle/record`：侧边栏业务闭环实际调用的状态、判断建议与跟进记录接口；必须持有 MarketClaw session 并执行租户校验。
- `/api/arsenal/content-supply`：资料推荐页实际调用的企业资料接口；必须持有 MarketClaw session 并执行租户校验。
- `/api/admin`、`/api/auth/logout`：根布局实际调用的当前管理员状态与退出接口；继续由 MarketClaw session 和角色校验保护，`/admin` 页面本身不放行。
- `/_next/static/` 与 `/_next/image/`：上述页面正常加载所需的静态资产。

`/login`、`/admin` 和其他内部页面继续受 Nginx Basic Auth 保护。不得删除整个虚拟主机的 Basic Auth。变更前需在实际生产配置中逐条确认 location 优先级，变更后只验证上述入口、现有管理入口仍受保护以及当前生产版本身份未改变。
