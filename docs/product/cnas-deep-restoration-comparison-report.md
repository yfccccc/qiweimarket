# CNAS 深度恢复对照报告

本报告基于用户人工体验失败后的新标准生成。当前不得再使用 `MARKETCLAW_CNAS_GOLDEN_PRODUCT_PARITY_RESTORED_ON_CURRENT_CORE` 作为产品结论。

## 结构对照

```text
oldBaselineElement=app\wecom-sidebar\cnas-sales-assistant.tsx 的单屏 CNAS 销售助手
newEquivalentElement=components\battle-console.tsx 的 cnas-golden-workbench
parityStatus=READY_FOR_MANUAL_REACCEPTANCE_CANDIDATE
remainingGap=需要用户重新人工体验确认；本机截图验收受 Node dev OOM 阻断
```

| oldBaselineElement | newEquivalentElement | parityStatus | remainingGap |
| --- | --- | --- | --- |
| 原顶部产品与客户身份区 | `golden-header` + `customer-pin` | restored | 待人工确认视觉密度 |
| 原企业微信环境状态 | `WeComChannelAdapter` + `channel-banner` | restored | 真实企业微信凭据仍未接入，保持本地演示 |
| 原客户信息区 | `customer-pin` + `context-grid` | restored | 待人工确认是否足够醒目 |
| 原问题输入区 | `advisor-section` | restored | 待人工体验输入效率 |
| 原参谋分析区 | `analysis-section` 六格结构 | restored | 仍为本地规则分析，不调用真实 AI |
| 原三档回复区 | `reply-switcher` + `replyDrafts` | restored | 待人工确认回复质量 |
| 原编辑与复制区 | `reply-editor` + `一键复制` + `企业微信草稿承接` | restored | 浏览器截图验收未完成 |
| 原资料推荐区 | `material-section` 资料卡片 | restored | 资料预览页未展开 |
| 原跟进建议区 | `followup-section` | restored | 待人工确认跟进字段是否够用 |
| 原记录区 | `record-section` + `/api/battle/record` | restored | 已通过脚本验证保存链路 |
| 原窄屏样式 | `.wecom-workbench width: min(100%, 480px)` | restored_by_css | 真实浏览器截图被本机 OOM 阻断 |
| 原桌面适配 | `.web-workbench` 两列布局 | restored_by_css | 真实浏览器截图被本机 OOM 阻断 |

## 已完成验证

```text
lint=PASS
typecheck=PASS
build=PASS
test:cnas=PASS
test:local-loop=PASS
test:product-parity=PASS
test:wecom-sidebar=PASS
test:auth-mode=PASS
test:http-loop=PASS_ONCE_WITH_TURBO_DEV_BEFORE_NODE_MEMORY_EXHAUSTION
crossBusinessPackLeakage=0
```

## 未完成验证

```text
browserScreenshotAcceptance=BLOCKED_BY_LOCAL_NODE_DEV_OOM
screenshotsCaptured=false
wecomAfterScreenshotPath=NOT_AVAILABLE
desktopAfterScreenshotPath=NOT_AVAILABLE
```

阻断细节：`next dev --turbo` 曾完成一次 HTTP 闭环，但后续浏览器截图脚本在编译 `/` 时触发 `Fatal process out of memory: Zone` / `memory allocation failed`。`next build`、`tsc --noEmit` 均已通过，因此当前阻断是本机 dev 编译内存状态，不是 TypeScript 或构建错误。

## 当前结论

```text
manualAcceptancePassed=false
productParityAccepted=false
bestProductStateReached=false
recommendedNextAction=先在更干净的本地 Node 会话或重启后的机器上补跑 browser screenshot acceptance，再交给用户人工复验。
```
