const META = Object.freeze({
  classification: "SYNTHETIC",
  realPilot: false,
  holdout: false,
  version: "GENERALIZATION_HARDENING_SEQUENCE_03_V1"
});

function makeFamily(family, expectation, messages) {
  return messages.map((text, index) => Object.freeze({
    id: `${family}-${String(index + 1).padStart(2, "0")}`,
    family,
    text,
    ...expectation
  }));
}

const noAssets = Object.freeze({ allowedAssets: [], requireAsset: false });

const cases = [
  ...makeFamily("positive_feedback", {
    expectedIntents: ["positive_feedback"], forbiddenIntents: ["negative_feedback", "service_complaint", "quality_concern"],
    polarity: "POSITIVE", targetSpecificity: "UNKNOWN_TARGET", ...noAssets
  }, [
    "这回处理得蛮好", "整体效果挺不错", "本次配合很顺畅", "服务做得很到位",
    "结果我很满意", "这次表现可以的", "做得确实不错", "沟通体验很好",
    "目前看着挺好", "这一轮配合满意", "效果比预想好", "处理得让人放心"
  ]),
  ...makeFamily("vague_negative", {
    expectedIntents: ["negative_feedback"], forbiddenIntents: ["positive_feedback", "service_complaint"],
    polarity: "NEGATIVE", targetSpecificity: "UNKNOWN_TARGET", ...noAssets
  }, [
    "太差劲了", "真让人失望", "糟透了", "很不满意", "这回不太行",
    "体验一塌糊涂", "完全没达到预期", "实在让人窝火", "这也太糟了",
    "结果令人失望", "整体感觉很差", "这次真的不行"
  ]),
  ...makeFamily("service_complaint", {
    expectedIntents: ["service_complaint"], forbiddenIntents: ["positive_feedback"], polarity: "NEGATIVE",
    subjects: ["SERVICE"], targetSpecificity: "SPECIFIC_TARGET", ...noAssets
  }, [
    "你们客服处理太敷衍", "这次服务态度很差", "对接人员一直不负责", "售后处理让我不满意",
    "工作人员办事太拖拉", "你们的响应实在不专业", "这次沟通服务很糟糕", "负责对接的人根本不上心",
    "我要投诉这次售后服务", "处理人员的态度不能接受", "客服办事效率太差", "对你们这次服务非常失望"
  ]),
  ...makeFamily("urgency_unknown", {
    expectedIntents: ["urgency"], targetSpecificity: "UNKNOWN_TARGET", deliverySemantics: ["URGENCY"], ...noAssets
  }, [
    "麻烦快一些", "能抓紧吗", "请尽快", "速度提一提", "这边比较着急", "赶紧处理",
    "能不能加快", "越快越好", "帮忙催一下", "时间很紧", "请加急", "麻烦提速"
  ]),
  ...makeFamily("urgency_delivery", {
    expectedIntents: ["urgency", "delivery_question"], subjects: ["DELIVERY"], deliverySemantics: ["URGENCY", "CURRENT_DELIVERY_DATE"],
    targetSpecificity: "SPECIFIC_TARGET", allowedAssets: ["delivery-current"], requireAsset: true
  }, [
    "这批货请尽快发出", "订单交付能加快吗", "这次到货时间很紧", "当前排产麻烦提速",
    "项目等着这批材料到货", "这张订单需要加急交付", "货物能不能早点发", "本批产品请抓紧交货",
    "现有订单麻烦尽快排期", "这批货赶着到现场", "当前发货进度请加快", "这次交货越快越好"
  ]),
  ...makeFamily("current_delivery", {
    expectedIntents: ["delivery_question"], subjects: ["DELIVERY"], deliverySemantics: ["CURRENT_DELIVERY_DATE"],
    groundingRequirement: "CUSTOMER_CONTEXT_REQUIRED", allowedAssets: ["delivery-current"], requireAsset: true
  }, [
    "这批货哪天能到", "当前订单什么时候交", "我们的货排到哪天了", "这次发货预计是什么时候",
    "现有订单多久可以交付", "本批产品何时出库", "这张单子的到货日是哪天", "现在排产到什么节点了",
    "这批材料还要多久发出", "订单预计什么时候送到", "当前项目的交货日能确认吗", "这次货物什么时间到场"
  ]),
  ...makeFamily("general_delivery", {
    expectedIntents: ["delivery_question"], subjects: ["DELIVERY"], deliverySemantics: ["GENERAL_LEAD_TIME"],
    groundingRequirement: "APPROVED_SOURCE_REQUIRED", approvedSourceGap: true,
    allowedAssets: ["delivery-policy"], requireAsset: true
  }, [
    "你们一般交货要多久", "贵司标准交付周期怎样", "正常情况下交期多长", "公司的常规交货周期是多少",
    "通常从下单到发货要多久", "你们标准排产周期怎么定", "一般订单几天可以交付", "正常交货时长有正式说明吗",
    "贵司通常多久安排发货", "标准交期按什么周期执行", "常规订单的交付时间多长", "你们平时的交货周期是多少"
  ]),
  ...makeFamily("delay_cause", {
    expectedIntents: ["delay_cause_question"], subjects: ["DELIVERY"], deliverySemantics: ["DELAY_REASON"],
    groundingRequirement: "CUSTOMER_CONTEXT_REQUIRED", ...noAssets
  }, [
    "这次延期是什么原因", "为什么进度被耽搁了", "本次交付为何推迟", "怎么又出现延误",
    "这回拖期的原因是什么", "为什么没有按时完成", "是什么导致项目延期", "进度落后是哪里造成的",
    "交付推迟到底怎么回事", "本轮为什么拖慢了", "这次没有准时是因为什么", "当前延误需要查明什么原因"
  ]),
  ...makeFamily("resolution_time", {
    expectedIntents: ["resolution_timeline_question"], deliverySemantics: ["RESOLUTION_TIME"],
    targetSpecificity: "IMPLIED_TARGET", groundingRequirement: "CUSTOMER_CONTEXT_REQUIRED", ...noAssets
  }, [
    "这个问题何时能处理好", "这件事还要多久解决", "返工什么时候结束", "维修预计哪天完成",
    "当前异常多久能恢复", "这项处理何时可以收尾", "问题解决还需要多长时间", "这次整改什么时候完成",
    "这个状况哪天能好", "处理结果预计什么时候有", "目前的问题多久可以搞定", "这件事情什么时候能彻底解决"
  ]),
  ...makeFamily("price_objection", {
    expectedIntents: ["price_objection"], forbiddenIntents: ["discount_request"], subjects: ["PRICE"],
    groundingRequirement: "CUSTOMER_CONTEXT_REQUIRED", allowedAssets: ["price-explanation"], requireAsset: true
  }, [
    "这个报价有点高", "价格超出预算了", "你们的费用不低", "整体成本压力太大",
    "当前报价比预期贵", "这套方案价格偏高", "费用这块我们承受不了", "报价数字让人有压力",
    "这个价格确实太贵", "成本已经超过预算", "你们报的价高了不少", "目前的价格我们难以接受"
  ]),
  ...makeFamily("discount_request", {
    expectedIntents: ["discount_request"], forbiddenIntents: ["price_objection"], subjects: ["DISCOUNT"],
    groundingRequirement: "APPROVED_SOURCE_REQUIRED", approvedSourceGap: true,
    allowedAssets: ["discount-policy"], requireAsset: true
  }, [
    "能给一些优惠吗", "价格可以再让一点吗", "麻烦报个折扣价", "这单能不能便宜些",
    "可以申请一点折扣吗", "请给个优惠方案", "价格还有下调空间吗", "能按优惠后的价格算吗",
    "这次能打个折吗", "麻烦帮忙申请优惠", "能否给到更优惠的报价", "这张订单可以让点价吗"
  ]),
  ...makeFamily("material_knowledge", {
    expectedIntents: ["material_knowledge_question"], forbiddenIntents: ["product_material_question"], subjects: ["MATERIAL"],
    groundingRequirement: "GENERAL_KNOWLEDGE_ALLOWED", allowedAssets: ["material-knowledge"], requireAsset: true
  }, [
    "白橡木通常有什么特点", "红橡与白蜡木如何比较", "不同木材的稳定性差异是什么", "木材含水率一般影响什么",
    "实木和复合材的常见区别", "木材纹理会带来哪些一般差异", "白蜡木适合哪些常见场景", "橡木类材料通常怎么区分",
    "木材开裂常见受哪些因素影响", "不同材种的硬度怎么理解", "一般怎样比较两种木料", "精配料作为行业术语是什么意思"
  ]),
  ...makeFamily("product_material", {
    expectedIntents: ["product_material_question"], forbiddenIntents: ["material_knowledge_question"], subjects: ["PRODUCT", "MATERIAL"],
    groundingRequirement: "APPROVED_SOURCE_REQUIRED", approvedSourceGap: true,
    allowedAssets: ["product-spec"], requireAsset: true
  }, [
    "你们这款桌面用的是什么木材", "这个型号的材质能确认吗", "该产品是不是实木", "这批板材的材料构成是什么",
    "这件产品具体用了哪种木料", "你们这个货品属于复合材吗", "当前型号的成分以什么为准", "这款产品有正式材质说明吗",
    "这个柜体到底是什么材质", "该系列用的是原木还是板材", "这件货的木材种类是什么", "你们这款产品的用料能核实吗"
  ]),
  ...makeFamily("enterprise_profile", {
    expectedIntents: ["enterprise_profile_question"], subjects: ["COMPANY_CAPABILITY"],
    groundingRequirement: "APPROVED_SOURCE_REQUIRED", approvedSourceGap: true,
    allowedAssets: ["enterprise-profile"], requireAsset: true
  }, [
    "你们公司具体能提供什么", "贵司有哪些正式产品", "你们的服务能力范围是什么", "选择你们有什么可核实的理由",
    "公司目前能做哪些品类", "你们有哪些经过确认的能力", "贵司的产品范围在哪里看", "你们能承接哪些服务",
    "公司优势有没有正式资料", "为什么应该考虑和你们合作", "你们当前提供哪些产品", "贵司能力边界如何确认"
  ]),
  ...makeFamily("ambiguous_reference", {
    expectedIntents: ["ambiguous_reference_question"], targetSpecificity: "UNKNOWN_TARGET",
    groundingRequirement: "CLARIFICATION_REQUIRED", ...noAssets
  }, [
    "这个到底怎么回事", "那是什么情况", "这是什么意思", "到底是什么东西",
    "这个还没好吗", "那边什么时候好", "这样怎么办", "这怎么处理",
    "这个为什么不对", "那件事进展如何", "目前这个是什么状态", "这样下去怎么弄"
  ]),
  ...makeFamily("trust_commitment", {
    expectedAnyIntents: ["trust_concern", "commitment_concern"], subjects: ["COMMITMENT"],
    groundingRequirement: "CUSTOMER_CONTEXT_REQUIRED", ...noAssets
  }, [
    "你们说的话还能信吗", "我对你们的可信度有顾虑", "之前答应的为什么没兑现", "过去说好的事情还没做到",
    "这次还能保证做到吗", "未来能按承诺执行吗", "别只说得好听", "我们现在不太敢相信了",
    "你们承诺的履行情况如何", "过去的说法到底有没有落实", "后面能不能给出可靠保证", "这次请不要再光说不做"
  ]),
  ...makeFamily("crack_adjacent", {
    expectedAnyIntents: ["quality_concern", "warranty_coverage_question", "risk_responsibility_question", "unresolved_past_issue"],
    subjects: ["CRACK"], groundingRequirement: "CLARIFICATION_REQUIRED", ...noAssets
  }, [
    "木材开裂一般和哪些因素有关", "这处裂纹需要先确认什么", "开裂在你们质保范围内吗", "裂缝是否属于售后保障",
    "如果出现开裂由谁负责", "产品裂开后责任怎么界定", "上次的裂纹到现在还没处理", "之前开裂的问题仍未解决",
    "这次开裂是什么情况", "裂缝怎么排查", "开裂能直接判断是谁的问题吗", "发现裂纹下一步该核对什么"
  ]),
  ...makeFamily("multi_intent", {
    expectedAnyIntents: ["price_objection", "discount_request", "delivery_question", "quality_concern", "trust_concern", "risk_responsibility_question"],
    minimumIntentCount: 2, targetSpecificity: "SPECIFIC_TARGET", allowedAssets: ["price-explanation", "discount-policy", "delivery-current", "quality-control", "responsibility-policy"], requireAsset: false
  }, [
    "价格偏高，而且这批货什么时候能交", "能优惠一点并确认当前交期吗", "品质不稳定，我们怎么继续信任你们", "如果质量出问题由谁负责处理",
    "报价有压力，交付也不能再拖", "折扣政策和标准交期都需要确认", "这批货有色差，后续责任怎么算", "产品开裂而且上次承诺没兑现",
    "当前价格太高，能不能尽快发货", "我们担心品质，也想了解售后保障", "订单延期了，具体原因和解决时间是什么", "材质需要核实，同时请确认这张单的交货日"
  ]),
  ...makeFamily("keyword_counterexamples", {
    expectedAnyIntents: [], forbiddenIntents: [], ...noAssets
  }, [
    "价格不是问题，只想确认交期", "不用优惠，按原报价执行", "之前只是了解过材料知识", "老板今天不参与这个讨论",
    "颜色很好，不是在反馈色差", "这次速度正常，不需要加快", "我们从未要求你们保证固定结果", "保障一词出现在合同标题里",
    "开裂这个词只是培训主题", "快递已经到了，不是在催交付", "不错，但我还要核对具体规格", "公司能力不是这次沟通重点"
  ])
];

module.exports = Object.freeze({ meta: META, cases: Object.freeze(cases) });
