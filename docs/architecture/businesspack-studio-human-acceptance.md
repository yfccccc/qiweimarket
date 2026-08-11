# BusinessPack Studio Human Acceptance Checklist

前置条件：本地服务使用 `AUTH_MODE=test`，受控 Knowledge root 中已有验收用 `.md` / `.txt` 文件。不得使用真实客户、发送外部消息或修改 V1 四模块数据。

1. 打开 `http://127.0.0.1:3214/login`，选择管理员测试身份。
2. 打开 `http://127.0.0.1:3214/businesspack-studio`，确认页面明确显示当前管理员身份。
3. 若 Project 列表为空，点击“初始化本地测试 Project”；确认这是显式 test-only 操作。
4. 选择“原配精材销售助手｜Studio 测试 Project”，确认 Project、BusinessPack、Production 与 Pointer Revision 清晰可见。
5. 手工把 URL 的 `projectId` 改成不存在的值，确认页面阻断且不回退到其他 Project；随后返回正确 Project。
6. 在 Knowledge Picker 中只应看到受控目录内的 MD/TXT；确认路径、大小、hash 与只读预览可辨认。
7. 选择两个知识文件，点击“创建 Candidate 与 Snapshot”。
8. 确认 Candidate 为 `locked`、`enabled=false`，Snapshot 为 `CURRENT`，同时 Production 没有变化。
9. 点击“运行 10-case Arena”，确认显示恰好 10 个 synthetic cases 及总结果。
10. 展开两个 case，核对输入、预期意图、实际回复、Result Identity 与失败原因区域。
11. 检查“发布门槛”只显示 Trusted GateReport、GateReport Hash，并且所有 gate 状态清楚。
12. 填写审核说明并点击 `APPROVE`；确认 reviewer 是当前登录身份，页面没有可编辑 reviewer 字段。
13. 点击“发布 Release”，阅读确认框并确认；确认新 Release 显示“已发布但未上线”，Production 仍是原版本。
14. 点击“上线此 Release”，阅读 Production 切换确认框并确认；确认 active Release 与 Pointer Revision 更新。
15. 在历史版本上点击“回退到此版本”，确认回退只移动 pointer，不删除较新 Release 或证据。
16. 刷新页面，确认 active 标识、历史 Release、审核与 Gate 状态保持一致。
17. 失败态抽查：没有 Arena/APPROVE 时 Publish 应禁用；Arena FAIL、Snapshot INVALID 或审批失效时不得发布。
18. 并发态抽查：使用过期页面尝试上线或回退时，应提示 Production 已变化并要求刷新，不得静默覆盖。

验收停止条件：跨 Project 数据出现、Candidate 进入 V1 Production、Gate/Reviewer 可由浏览器伪造、Publish 自动上线、回退删除历史证据、任何 Customer/BattleRecord 写入或外部自动发送。
