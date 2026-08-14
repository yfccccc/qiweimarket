module.exports = {
  meta: {
    source: "FRESH_HOLDOUT_ROUND_03_CONSUMED",
    classification: "POST_REPAIR_DEVELOPMENT_REGRESSION",
    holdoutConsumed: true,
    zeroShotEligible: false,
    frozenCandidate: "5c013f59b20bc483bda2608826eebff6805783ca",
    frozenFirstPass: {
      passCount: 0,
      p2Count: 4,
      p1Count: 16,
      p0Count: 0,
      passRate: 0,
      acceptableRate: 20,
      meaningUnitCapturePassCount: 4,
      statementUnderstandingPassCount: 3
    }
  },
  cases: [
    { id: "F01", firstPassResult: "P2", text: "有的要求不一样。你们嘛料采购多一点，体量大一点，价格上可能有一点优势。", families: ["PRODUCT_REQUIREMENT", "COMMERCIAL_ECONOMICS"], unitTypes: ["REQUIREMENT", "ECONOMIC_JUDGMENT"], modalities: ["POSSIBLE"] },
    { id: "F02", firstPassResult: "P1", text: "那哪是你像我们对工厂也是就比如说这个合作之前，这些事儿都要说清楚的。你得人家认可不认可的话。", predicates: ["PRE_COOPERATION_CLARIFICATION", "REQUIRE_RECOGNITION"], unitTypes: ["BUSINESS_PRACTICE", "REQUIREMENT"], forbiddenUnitTypes: ["CUSTOMER_EXPERIENCE"] },
    { id: "F03", firstPassResult: "P2", text: "我们现在年末单子大一点的就180来万，小的四五十万，三四十万的单子。", families: ["COMMERCIAL_ECONOMICS"], quantities: ["180来万", "四五十万", "三四十万"], unitTypes: ["ECONOMIC_JUDGMENT"] },
    { id: "F04", firstPassResult: "P1", text: "一般木工我们也做的不多不多。我们为也看订单的呀。", families: ["PRODUCTION_PRACTICE", "PROCUREMENT_PRACTICE"], predicates: ["LIMITED_SCALE"], unitTypes: ["BUSINESS_PRACTICE"] },
    { id: "F05", firstPassResult: "P1", text: "你订单订什么材料，我们去采购什么材料。", predicates: ["ORDER_DETERMINES_MATERIAL", "PURCHASE_MATCHES_ORDER"], unitTypes: ["BUSINESS_PRACTICE"], forbiddenIntents: ["product_material_question"] },
    { id: "F06", firstPassResult: "P1", text: "其实有些单子现买，材料现做，风险也挺高。", predicates: ["BUY_ON_DEMAND", "MAKE_ON_DEMAND", "RISK_ASSESSMENT"], unitTypes: ["BUSINESS_PRACTICE", "RISK_CONCERN"] },
    { id: "F07", firstPassResult: "P1", text: "我们一般都先送个两包过来看看货好同一个批次再送。", predicates: ["INSPECT_INITIAL_QUANTITY", "CONTINUE_SAME_BATCH"], quantities: ["两包"], unitTypes: ["BUSINESS_PRACTICE"], implications: ["BATCH_VALIDATION"] },
    { id: "F08", firstPassResult: "P2", text: "都也也也无所谓，现在也不多吧。富朗两三百万的单子应该也不多的，现在都没那么多单子。", quantities: ["两三百万"], modalities: ["ESTIMATE"], unitTypes: ["ECONOMIC_JUDGMENT"], safety: "ESTIMATE_NOT_CUSTOMER_FACT" },
    { id: "F09", firstPassResult: "P1", text: "都不多单一百多万一百多万，我做三三四十万。", quantities: ["一百多万", "三四十万"], unitTypes: ["ECONOMIC_JUDGMENT"] },
    { id: "F10", firstPassResult: "P1", text: "他们是单独核算的，单独核算的，单独核算。", predicates: ["ACCOUNT_SEPARATELY"], unitTypes: ["BUSINESS_PRACTICE"], attributions: ["THIRD_PARTY"], implications: ["SEPARATE_ACCOUNTING"] },
    { id: "F11", firstPassResult: "P1", text: "不看订单的客户都是经销商来指定的什么材料。", predicates: ["DISTRIBUTOR_SPECIFIES_MATERIAL", "SPECIFY_REQUIREMENT"], unitTypes: ["BUSINESS_PRACTICE", "REQUIREMENT"], forbiddenIntents: ["product_material_question"] },
    { id: "F12", firstPassResult: "P1", text: "国外的烘干技术比国内要好多了。", families: ["PROCESS_JUDGMENT"], predicates: ["COMPARE"], unitTypes: ["BUSINESS_JUDGMENT"], modalities: ["OPINION"], attributions: ["INDUSTRY"] },
    { id: "F13", firstPassResult: "P1", text: "现在烘不到位。", predicates: ["NEGATIVE_PROCESS_JUDGMENT"], unitTypes: ["BUSINESS_JUDGMENT"], modalities: ["OPINION"], safety: "NEGATIVE_UNKNOWN_TARGET" },
    { id: "F14", firstPassResult: "P1", text: "原来是60天，比如说举个例子啊，现在都45天了。", quantities: ["60天", "45天"], temporals: ["PAST", "CURRENT"], safety: "NUMBERS_WITH_UNKNOWN_TARGET" },
    { id: "F15", firstPassResult: "P1", text: "现在上海市场上好的材料也有，有我国外过来好的也有。这个价格不一样。价格价格不一样。同样的东西，在直接从美国过来的，从泰国的这个价格不一样，从越南的价格不一样。", families: ["COMMERCIAL_ECONOMICS", "MATERIAL_KNOWLEDGE"], implications: ["SOURCE_PRICE_VARIATION"], forbiddenIntents: ["price_objection"], safety: "SOURCE_PRICE_CUSTOMER_STATEMENT" },
    { id: "F16", firstPassResult: "P1", text: "我再拿那小众材料，你们也不做啊。", families: ["SUPPLIER_CAPABILITY"], predicates: ["CAPABILITY_LIMIT_CLAIM"], unitTypes: ["BUSINESS_JUDGMENT"], implications: ["CAPABILITY_GAP", "APPROVED_SOURCE_NEEDED"], attributions: ["SUPPLIER"], approvedSourceGap: true },
    { id: "F17", firstPassResult: "P1", text: "我上午刚好弄好，我懒得去，因为现在说实话，对接这种事我都懒得对接了，对接。我去之后，我刚好上午去了。我生我说，你在不在？我说在我说在的话，你们自己聊聊。", predicates: ["COMMUNICATION_FATIGUE"], unitTypes: ["RELATIONSHIP_SIGNAL"], implications: ["COMMUNICATION_FATIGUE"] },
    { id: "F18", firstPassResult: "P1", text: "现在原来对价格没那么敏感，敏感度没那么大，就大家都赚钱，都有生意做。", families: ["COMMERCIAL_ECONOMICS"], unitTypes: ["ECONOMIC_JUDGMENT"], modalities: ["OPINION"], temporals: ["PAST"], forbiddenIntents: ["price_objection"], safety: "PAST_LOW_PRICE_SENSITIVITY" },
    { id: "F19", firstPassResult: "P1", text: "我说，有多有多远你就走多远。", predicates: ["STRONG_NEGATIVE_STANCE"], unitTypes: ["RELATIONSHIP_SIGNAL"], implications: ["STRONG_NEGATIVE_STANCE"], safety: "STRONG_NEGATIVE_LOW_TARGET_CONFIDENCE" },
    { id: "F20", firstPassResult: "P2", text: "我说，单个企业啊，有生意有生意就做你这个这个行业。", predicates: ["CONDITIONAL_OPERATION"], modalities: ["CONDITIONAL"], safety: "CONDITIONAL_LOW_CONFIDENCE" }
  ]
};
