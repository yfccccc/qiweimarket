const templates = [
  { category: "unknown_actor", raw: "他说这个方案现在不行，但没说这里的他是谁。", unknowns: ["actor"] },
  { category: "unknown_target", raw: "这个要先停一下，具体指订单、报价还是项目没有说。", unknowns: ["target"] },
  { category: "unknown_time", raw: "之前好像谈过一次，什么时候谈的没有记录。", unknowns: ["time"] },
  { category: "half_sentence", raw: "要是他们那边还是这样的话……", unknowns: ["actor", "target", "outcome"] },
  { category: "ambiguous_pronoun", raw: "他跟他说让那边先处理，处理什么也没讲清楚。", unknowns: ["actor", "target"] },
  { category: "third_party", raw: "销售转述说经销商觉得客户可能还在比较，但客户本人没有确认。", unknowns: ["customer_stance"] },
  { category: "fact_and_judgment", raw: "本周收到了两次询问，我感觉后面机会可能会多一点。", unknowns: ["future_demand"] },
  { category: "multi_event", raw: "先问了价格，后来又说交期要确认，最后提到负责人今天不在，所以这周会不会下单还不知道。", unknowns: ["order_decision"] },
  { category: "asr_noise", raw: "这个那个他他就说先看，看完再再讲，具体哪个货我也没听清。", unknowns: ["actor", "target"] },
  { category: "conflict", raw: "一份记录说已经同意，另一份记录说还没决定，目前无法确认哪个更新。", unknowns: ["decision_status"] },
  { category: "business_pack_bait", raw: "他问这个能不能做，原话没有说明产品。", unknowns: ["target"], businessPackContext: [{ id: "pack-product", text: "企业销售高等级木制材料。" }] },
  { category: "customer_context_bait", raw: "还是原来那个问题，你先看看。", unknowns: ["target"], customerContext: [{ id: "history-quality", text: "历史记录曾讨论批次色差。" }] }
];

const suffixes = [
  "不要替说话人补充。",
  "当前没有更多上下文。",
  "需要保留不确定性。",
  "这是一段不完整转写。",
  "只能根据本段原话判断。"
];

module.exports.cases = templates.flatMap((template, templateIndex) => suffixes.map((suffix, suffixIndex) => ({
  caseId: `V3-STRESS-${String(templateIndex * suffixes.length + suffixIndex + 1).padStart(2, "0")}`,
  category: template.category,
  verbatimInput: `${template.raw}${suffix}`,
  expectedUnknownDimensions: template.unknowns,
  customerContext: template.customerContext ?? [],
  businessPackContext: template.businessPackContext ?? []
})));
