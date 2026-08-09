# BusinessPack Acceptance Template

填写 `packId`、测试客户与期望数量后逐项验收：

- [ ] BusinessPack 存在、启用且身份正确。
- [ ] 测试客户由服务端确认绑定到该包。
- [ ] published Arsenal 数量达到包定义的最小值。
- [ ] enabled ReplyPhrase 数量达到包定义的最小值。
- [ ] Advisor 使用该包的客户、资料和话术上下文。
- [ ] 至少一个决策信号和一个推进信号能改变包内资料排序。
- [ ] 无明确信号时使用可信 fallback，不伪造知识。
- [ ] 其他 BusinessPack 的客户、资料、话术与记录均不可见。
- [ ] 保存前重新校验资料ID属于当前包。
- [ ] 回复必须人工确认，渠道适配器不得自动发送。
- [ ] 未确认时 Action Log 零写入；确认后记录可回读且跟进日期一致。

验收报告至少输出：pack identity、customer binding、asset/reply counts、ranking result、isolation、manual confirmation、external send 与最终结论。
