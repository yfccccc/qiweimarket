module.exports = {
  meta: {
    sequence: "REAL_LANGUAGE_SEMANTIC_REBUILD_SEQUENCE_01",
    classification: "DEVELOPMENT_REGRESSION",
    holdoutStatus: "NOT_FRESH_HOLDOUT",
    sourceType: "CONSUMED_REAL_CUSTOMER_VOICE",
    realOrSynthetic: "REAL_CONSUMED",
    holdoutConsumed: true,
    allowedForRegression: true,
    candidateFirstExposed: "77909bc48eb26c4ccb39471ae76c1cb23acb3634"
  },
  cases: [
    { id: "F01", text: "你们价格卖得高。", evidenceGrade: "A", kind: "statement", expectedTypes: ["OBJECTION"], expectedSubjects: ["PRICE"], expectedImplications: ["PRICE_RESISTANCE"] },
    { id: "F02", text: "你们比别人卖得贵。", evidenceGrade: "A", kind: "statement", expectedTypes: ["OBJECTION", "COMPARISON"], expectedSubjects: ["PRICE"], expectedImplications: ["PRICE_RESISTANCE"] },
    { id: "F03", text: "怎么这么要这么多钱啊？", evidenceGrade: "A", kind: "question", expectedTypes: ["OBJECTION"], expectedSubjects: ["PRICE"], expectedImplications: ["PRICE_RESISTANCE"] },
    { id: "F04", text: "给我折50块。", evidenceGrade: "A", kind: "request", expectedTypes: ["BUSINESS_FACT"], expectedSubjects: ["DISCOUNT"] },
    { id: "F05", text: "这个钱货还没发齐，他就要钱了。", evidenceGrade: "A", kind: "statement", expectedTypes: ["BUSINESS_FACT", "STATUS"], expectedSubjects: ["PAYMENT", "DELIVERY"], expectedImplications: ["PAYMENT_DELIVERY_MISMATCH"], expectedModality: "ACTUAL_CURRENT" },
    { id: "F06", text: "我给你推啊，你报价发给我啊。", evidenceGrade: "A", kind: "request", expectedTypes: ["REQUEST"], expectedSubjects: ["QUOTE"] },
    { id: "F07", text: "我不做原木。", evidenceGrade: "A", kind: "statement", expectedTypes: ["REJECTION"], expectedSubjects: ["MATERIAL"], forbiddenIntent: "delay_impact" },
    { id: "F08", text: "不能带白边。", evidenceGrade: "A", kind: "statement", expectedTypes: ["CONSTRAINT"], expectedSubjects: ["APPEARANCE"], expectedImplications: ["PRODUCT_CONSTRAINT"] },
    { id: "F09", text: "黑胡桃直纹和山纹，哪个更方便做？", evidenceGrade: "A", kind: "knowledge", expectedTypes: ["KNOWLEDGE_QUERY", "COMPARISON"], expectedSubjects: ["MATERIAL", "APPEARANCE"], knowledgeRoute: "GENERAL_DOMAIN_KNOWLEDGE" },
    { id: "F10", text: "怎么保证纹理效果", evidenceGrade: "A", kind: "knowledge", expectedTypes: ["KNOWLEDGE_QUERY"], expectedSubjects: ["APPEARANCE"], expectedImplications: ["APPROVED_SOURCE_NEEDED"], knowledgeRoute: "ENTERPRISE_CAPABILITY", approvedSourceGap: true },
    { id: "F11", text: "怎么保证美观度的可控性", evidenceGrade: "A", kind: "knowledge", expectedTypes: ["KNOWLEDGE_QUERY"], expectedSubjects: ["APPEARANCE"], expectedImplications: ["APPROVED_SOURCE_NEEDED"], knowledgeRoute: "ENTERPRISE_CAPABILITY", approvedSourceGap: true },
    { id: "F12", text: "有单先试试。", evidenceGrade: "A", kind: "statement", expectedTypes: ["TRIAL_INTENT"], expectedSubjects: ["ORDER"], expectedImplications: ["TRIAL_OPENNESS"] },
    { id: "F13", text: "自己拼自己开的，有一个好处呢。小废料都用。", evidenceGrade: "A", kind: "long_oral", expectedTypes: ["BUSINESS_PRACTICE", "BUSINESS_JUDGMENT", "ECONOMIC_JUDGMENT"], expectedSubjects: ["PROCESS", "MATERIAL"], expectedImplications: ["SELF_PROCESSING_ADVANTAGE"], minimumMeaningUnits: 3 },
    { id: "F14", text: "如果是你说能给人家工厂正常来讲，说自己加工差不了太多，谁也不愿意费这时间。", evidenceGrade: "A", kind: "long_oral", expectedTypes: ["BUSINESS_PRACTICE", "BUSINESS_JUDGMENT"], expectedSubjects: ["PROCESS"], minimumMeaningUnits: 2 },
    { id: "F15", text: "量不大的一点点东西的，那么到你们那里去买一点方便，对不对了？那你弄为一个单子，几十万的单子，那就不划算了。", evidenceGrade: "A", kind: "long_oral", expectedTypes: ["ECONOMIC_JUDGMENT", "BUSINESS_JUDGMENT"], expectedSubjects: ["ORDER", "PURCHASE"], expectedImplications: ["ECONOMIC_THRESHOLD"], minimumMeaningUnits: 3 },
    { id: "F16", text: "一个是材料的处理工艺，这是最关键的。再一个就是结构工艺。", evidenceGrade: "A", kind: "statement", expectedTypes: ["BUSINESS_JUDGMENT"], expectedSubjects: ["MATERIAL", "PROCESS"], expectedImplications: ["QUALITY_CONTROL_PRIORITY"], minimumMeaningUnits: 2 },
    { id: "F17", text: "你装个一年就全部拼的半开裂了什么的。那你要出售后那个就麻烦了，对啊。", evidenceGrade: "A", kind: "future_risk", expectedTypes: ["RISK_CONCERN"], expectedSubjects: ["CRACK", "WARRANTY"], expectedImplications: ["AFTERSALES_RISK"], expectedModality: "EXPECTED_FUTURE", futureRiskMustNotBecomeActualFact: true },
    { id: "F18", text: "像我们现在基本上都是按订单来买入采购的，也不可能去仓库里去放多少。", evidenceGrade: "A", kind: "statement", expectedTypes: ["BUSINESS_PRACTICE"], expectedSubjects: ["ORDER", "PURCHASE", "INVENTORY"], expectedImplications: ["INVENTORY_STRATEGY", "ORDER_DEPENDENCY"], expectedModality: "ACTUAL_CURRENT" },
    { id: "F19", text: "我们也跟他们做了这么多，主要就是含水率的问题。一个含水率。", evidenceGrade: "A", kind: "experience", expectedTypes: ["CUSTOMER_EXPERIENCE", "BUSINESS_JUDGMENT"], expectedSubjects: ["MATERIAL"], expectedModality: "ACTUAL_PAST" },
    { id: "F20", text: "上次有一个白象的台面，我叫他们弄，他们也弄不清。我后来自己上海去买了。", evidenceGrade: "A", kind: "experience", expectedTypes: ["CUSTOMER_EXPERIENCE"], expectedSubjects: ["PRODUCT", "PURCHASE"], expectedModality: "ACTUAL_PAST" }
  ]
};
