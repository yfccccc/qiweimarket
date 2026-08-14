module.exports = {
  meta: { classification: "SYNTHETIC", realPilot: false, holdout: false, distribution: "REAL_LANGUAGE_SHAPED" },
  cases: [
    { id: "S01", family: "price_statement", text: "这个报价吧，还是有点高。", expected: ["OBJECTION"], mode: "statement" },
    { id: "S02", family: "price_comparison", text: "同样的规格你们比那边贵不少。", expected: ["OBJECTION", "COMPARISON"], mode: "statement" },
    { id: "S03", family: "payment_delivery", text: "货还有两件没到，财务这会儿又催尾款。", expected: ["STATUS", "BUSINESS_FACT"], implications: ["PAYMENT_DELIVERY_MISMATCH"], mode: "statement" },
    { id: "S04", family: "quote_request", text: "嗯规格我等下推你，先把报价单发过来。", expected: ["REQUEST"], mode: "noisy" },
    { id: "S05", family: "material_rejection", text: "实木这条线我们不考虑。", expected: ["REJECTION"], forbidden: ["FOLLOW_UP"], mode: "statement" },
    { id: "S06", family: "appearance_constraint", text: "外观要求不要露白边。", expected: ["CONSTRAINT"], implications: ["PRODUCT_CONSTRAINT"], mode: "statement" },
    { id: "S07", family: "trial", text: "后面真有合适的单，可以先试一批。", expected: ["TRIAL_INTENT"], implications: ["TRIAL_OPENNESS"], mode: "conditional" },
    { id: "S08", family: "business_practice", text: "平常我们都是自己开料，边角也能接着用。", expected: ["BUSINESS_PRACTICE"], mode: "statement" },
    { id: "S09", family: "economic_judgment", text: "量小出去买省事，量一大人工材料算下来就不划算。", expected: ["ECONOMIC_JUDGMENT", "BUSINESS_JUDGMENT"], implications: ["ECONOMIC_THRESHOLD"], mode: "long_oral" },
    { id: "S10", family: "inventory", text: "我们不囤货，来了订单才采购。", expected: ["BUSINESS_PRACTICE"], implications: ["INVENTORY_STRATEGY", "ORDER_DEPENDENCY"], mode: "statement" },
    { id: "S11", family: "process_priority", text: "材料怎么处理是关键，结构工艺也得看。", expected: ["BUSINESS_JUDGMENT"], implications: ["QUALITY_CONTROL_PRIORITY"], mode: "statement" },
    { id: "S12", family: "general_knowledge", text: "直纹跟山纹一般有什么加工差别？", expected: ["KNOWLEDGE_QUERY"], route: "GENERAL_DOMAIN_KNOWLEDGE", mode: "question" },
    { id: "S13", family: "enterprise_capability", text: "你们用什么标准保证外观一致？", expected: ["KNOWLEDGE_QUERY"], route: "ENTERPRISE_CAPABILITY", sourceGap: true, mode: "question" },
    { id: "S14", family: "current_fact", text: "我这批板材现在为什么色泽不一样？", expected: ["KNOWLEDGE_QUERY"], route: "CURRENT_CUSTOMER_FACT", mode: "question" },
    { id: "S15", family: "future_risk", text: "用半年以后要是裂了，售后会很难弄。", expected: ["RISK_CONCERN"], modality: "CONDITIONAL", implications: ["AFTERSALES_RISK"], mode: "conditional" },
    { id: "S16", family: "past_experience", text: "去年有批桌面他们没弄明白，后来我另外买了。", expected: ["CUSTOMER_EXPERIENCE"], modality: "ACTUAL_PAST", mode: "experience" },
    { id: "S17", family: "current_status", text: "这单目前还没发齐。", expected: ["STATUS", "BUSINESS_FACT"], modality: "ACTUAL_CURRENT", mode: "fragment" },
    { id: "S18", family: "willingness", text: "条件合适的话我们愿意先看看效果。", expected: ["WILLINGNESS"], implications: ["TRIAL_OPENNESS"], mode: "conditional" },
    { id: "S19", family: "long_multi", text: "仓库放不了多少货嘛，基本有订单再去买，所以交期太长的话我们也不好接。", expected: ["BUSINESS_PRACTICE"], implications: ["INVENTORY_STRATEGY"], minimumUnits: 2, mode: "long_oral" },
    { id: "S20", family: "noisy_process", text: "那个，含水率这块儿，嗯，还是最要紧的一个。", expected: ["BUSINESS_JUDGMENT"], mode: "noisy" },
    { id: "S21", family: "amount_not_price", text: "尾款数目我知道，我问的是货什么时候发齐。", expected: ["BUSINESS_FACT"], forbidden: ["OBJECTION"], mode: "minimal_pair" },
    { id: "S22", family: "future_not_actual", text: "怕以后柜体会裂，不是说现在已经裂了。", expected: ["RISK_CONCERN"], forbiddenActualCrack: true, mode: "minimal_pair" },
    { id: "S23", family: "current_actual", text: "现在柜体确实正在开裂。", expected: ["BUSINESS_FACT"], modality: "ACTUAL_CURRENT", mode: "minimal_pair" },
    { id: "S24", family: "hybrid_knowledge", text: "一般山纹有什么特点，你们又怎么控制成品效果？", expected: ["KNOWLEDGE_QUERY"], route: "HYBRID", sourceGap: true, minimumUnits: 2, mode: "long_oral" }
  ]
};
