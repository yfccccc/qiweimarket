# MarketClaw 企业微信数据与智能专区程序

## 单一目标

该程序只完成：收到企业微信专区的会话新消息事件后，在销售显式查看当前单聊时，限定到当前员工与当前外部联系人，取得最多 30 条可分析消息的消息 ID/密钥材料，并调用企业微信专区通用模型生成结构化智能回复结果。

它不是聊天归档平台，不导出会话明文，不做质检、批量扫描、后台定时任务或自动发送。MarketClaw 普通服务器只处理消息 ID、加密密钥材料、任务 ID 和最终允许的结构化分析结果；原始聊天正文只在企业微信专区模型内使用。

## 官方约束

- 第三方应用接入时专区程序必须上传；模型可使用企业微信提供的通用模型。
- 专区程序必须监听 `0.0.0.0:8080`，使用官方 SDK 验签、解密和构造回包。
- 上传物是 `docker export` 生成的 Linux 根文件系统 tar，不能使用 `docker save`。
- 专区中的 `PATH`/`ENV` 可能丢失，所以启动命令固定为绝对路径 `/usr/local/marketclaw-datazone/start.sh`。
- 当前制品使用官方 Python 3.12 SDK 1.2.3；官方 SDK 来源与摘要见 `vendor/README.md`。

## 最小数据流

1. 专区收到 `conversation_new_message`，只临时保存 10 分钟有效 token，并通过 `spec_notify_app` 通知应用；不拉取正文。
2. 销售显式打开当前客户后，应用以通知 `notify_id`、服务端已验证的员工 userid 和当前 external_userid 调用 `prepare_current_conversation`。
3. 程序只执行一次 `sync_msg(limit=200, mode=0)`，不翻页、不循环，精确筛选当前一对一会话，最多返回最近 30 条消息的 `msgid` 与加密密钥材料；群聊和非文本/语音消息不进入本 P0。
4. 应用使用已配置的专区公钥对应私钥解开消息密钥，再调用 `start_analysis`。程序在专区内调用 `create_ww_model_task`；应用随后用 `get_analysis` 查询结果。
5. 程序只允许返回 `intent_label`、`judgment`、`recommended_reply`、`next_action`、`risk`；禁止原文、转录、人员标识、消息 ID、密钥和思考过程。
6. 销售必须人工确认并复制回复；程序没有发送接口。

## 构建与上传制品

上传制品名：`marketclaw-datazone-program-v1.tar`。

`build-artifact.ps1` 构建 Linux 镜像、运行纯逻辑测试，再用 `docker export` 生成上传 tar。它不会使用 MarketClaw 应用数据库或生产配置。若使用其他 Linux 构建机，也必须遵守相同的 `docker export` 规则。

服务商后台配置：

1. `应用管理 → 数据专区 → 数据与智能专区 → 添加自有程序`，上传 tar。
2. 启动命令填 `/usr/local/marketclaw-datazone/start.sh`，不传调试 token、access token 或其他 secret。
3. 按 `config/program-config.json` 登记三项能力与输入/输出协议，并只勾选 `sync_msg`、`create_ww_model_task`、`get_ww_model_result`、`spec_notify_app`。
4. 配置 `conversation_new_message` 回调到该程序。
5. 在企业微信通用模型中按 `config/model-prompt.md` 创建并审核发布模型能力，记录其 `ability_id`；不上传自有模型。
6. 在 MarketClaw 第三方应用权限详情中开启“数据与智能专区权限”，选择会话内容、上述程序和通用模型；不启用会话展示组件，因为 MarketClaw 不显示原始聊天。

完成以上步骤且专区程序审核/部署成功、应用权限显示已绑定后，即达到本轮停止点：可以进入下一步“获得企业授权”。本轮不操作企业授权、不购买接口、不设置企业会话范围或公钥、不读取真实会话。

## 后续应用侧契约（不属于冻结 v1.3.2）

下一版本需要新增隔离的 DataZone adapter，使用服务端授权企业 access token 调用官方 `sync_call_program`，接收专区通知，保管专区 RSA 私钥，并按三阶段能力调用。不得把该适配热补到 v1.3.2，也不得把会话明文交给 MarketClaw 服务器或现有外部模型。

## 官方文档

- 接入指引：https://developer.work.weixin.qq.com/document/path/99866
- 专区程序开发指引：https://developer.work.weixin.qq.com/document/path/99948
- 专区程序 SDK 与示例：https://developer.work.weixin.qq.com/document/path/100247
- 镜像文件配置：https://developer.work.weixin.qq.com/document/path/99955
- 获取会话记录：https://developer.work.weixin.qq.com/document/path/101365
- 产生会话回调：https://developer.work.weixin.qq.com/document/path/99853
- 通用模型：https://developer.work.weixin.qq.com/document/path/100289
