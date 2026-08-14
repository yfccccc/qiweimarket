import type {
  DeliverySemantic,
  GroundingRequirement,
  SalesSemanticFrame,
  SemanticBusinessSubject,
  SemanticSpeechAct,
  TrustSemantic
} from "@/lib/types";

type PatternGroup = { id: string; patterns: RegExp[] };

const SUBJECT_GROUPS: Array<PatternGroup & { subject: SemanticBusinessSubject }> = [
  { id: "subject-price", subject: "PRICE", patterns: [/价格|报价|报的价|费用|成本|预算|金额|单价|这个价/] },
  { id: "subject-discount", subject: "DISCOUNT", patterns: [/优惠|折扣|打.{0,2}折|让.{0,2}价|让(?:一点|点|一些)|便宜|下调空间/] },
  { id: "subject-payment", subject: "PAYMENT", patterns: [/付款|收款|账期|货款|尾款|定金|结款/] },
  { id: "subject-quote", subject: "QUOTE", patterns: [/报价单|报个价|询价/] },
  { id: "subject-order", subject: "ORDER", patterns: [/订单|单子|下单|试单|大单|小单/] },
  { id: "subject-inventory", subject: "INVENTORY", patterns: [/库存|仓库|备货|囤货|存货/] },
  { id: "subject-delivery", subject: "DELIVERY", patterns: [/交期|交货|交付|到货|发货|发出|排产|排期|出库|物流|进度|货物|订单|单子|这批货|本批|我们的货|货.{0,4}(?:排到|发出|交付|到场)|延期|延误|耽搁|拖期|推迟|拖慢|没有按时|未按时|没有准时|到场|送到/] },
  { id: "subject-quality", subject: "QUALITY", patterns: [/品质|质量|品控|验收(?:标准|要求|依据|结果|问题)|稳定性|不稳定/] },
  { id: "subject-color", subject: "COLOR", patterns: [/颜色|色差|色调|色泽|深浅|样板/] },
  { id: "subject-crack", subject: "CRACK", patterns: [/开裂|裂纹|裂缝|裂开/] },
  { id: "subject-material", subject: "MATERIAL", patterns: [/材质|材料|木材|木料|材种|木种|原木|实木|复合材|板材|配料|橡木|白蜡木|含水率|纹理|硬度|成分|用料/] },
  { id: "subject-appearance", subject: "APPEARANCE", patterns: [/美观|外观|视觉效果|直纹|山纹|白边/] },
  { id: "subject-process", subject: "PROCESS", patterns: [/工艺|加工|开料|拼板|自己拼|自己开/] },
  { id: "subject-product", subject: "PRODUCT", patterns: [/产品|型号|货品|这款|该系列|桌面|柜体|这件货|这件产品/] },
  { id: "subject-company", subject: "COMPANY_CAPABILITY", patterns: [/你们公司|贵司|公司.{0,6}(?:能|产品|服务|能力|优势)|你们.{0,8}(?:能做|产品|服务|能力|优势|提供|承接|合作)|选择你们|考虑.{0,3}(?:和|与)?你们合作/] },
  { id: "subject-responsibility", subject: "RESPONSIBILITY", patterns: [/责任|负责|承担|归谁|赔偿|怎么界定/] },
  { id: "subject-warranty", subject: "WARRANTY", patterns: [/质保|保修|售后保障|保障范围|保障政策|售后政策/] },
  { id: "subject-commitment", subject: "COMMITMENT", patterns: [/承诺|答应|保证|说好|说过|讲过|说的话|可信|信任|相信|兑现|落实|做到|光说|只说|说得好听/] },
  { id: "subject-service", subject: "SERVICE", patterns: [/客服|服务|售后处理|对接人员|对接的人|工作人员|处理人员|办事|响应|沟通体验|配合/] },
  { id: "subject-decision", subject: "DECISION", patterns: [/决定|决策|拍板|考虑|老板|负责人|领导|审批/] },
  { id: "subject-history", subject: "HISTORY", patterns: [/历史|以前|之前|此前|过去|上次|曾经|前一批/] }
];

const POSITIVE = [/不错|很好|挺好|蛮好|满意|顺畅|到位|放心|达到预期|比预想好|可以的|做得好/];
const NEGATIVE = [/差劲|很差|太差|糟|失望|不满意|不放心|不太行|不行|不能接受|不到位|没到位|未到位|一塌糊涂|没达到预期|窝火|敷衍|拖拉|不专业|不负责|不上心|有压力|压力太大|承受不了|太贵|偏高|高了不少|超出预算|超过预算|难以接受|投诉/];
const NEGATIVE_NEGATION = [/不(?:是|算).{0,4}(?:差|问题)|并非.{0,4}(?:差|问题)|没有不满意|不是在反馈|不是问题|无需担心/];
const QUESTION = [/[？?]/, /吗(?:$|[？?])/, /么(?:$|[？?])/, /为何|为什么|怎么|怎样|如何|多少|多久|何时|哪天|什么时候|能否|是不是|是否|有没有|能不能|可以不可以/, /(?:什么|哪种|哪个)(?:区别|特点|原因|材料|材质|工艺|产品|更|好|合适|意思)/];
const REQUEST = [/请|麻烦|帮忙|能否|能不能|可以.{0,5}吗|给.{0,5}(?:优惠|折扣|价格)|申请|抓紧|尽快|加急|提速|催一下|需要确认|需要核实|想了解/];
const GENERAL_POLICY = [/一般|通常|正常|标准|常规|平时|政策|范围|贵司|你们公司|公司的/];
const PAST = [/之前|此前|过去|以前|上次|曾经|前一批|那批|到现在|至今|仍未|还没/];
const FUTURE = [/以后|未来|后面|接下来|能不能保证|可以保证|会不会|将来|一年后|半年后|如果|假如|要是|万一|担心|怕/];
const CURRENT = [/这次|本次|这批|本批|当前|目前|现在|现有|这张|我们的货|这个订单|该订单|本轮/];
const AMBIGUOUS = [/到底(?:是)?什么|怎么回事|什么情况|什么意思|这样怎么办|怎么弄|怎么处理|为什么不对|还没好|什么时候好|什么状态|进展如何/];
const SPECIFIC_TARGET = [/订单|单子|这批货|本批|产品|型号|项目|货物|材料|报价|客服|服务|售后|对接人员|工作人员|处理人员|维修|返工|问题|异常|裂纹|开裂|色差|公司|贵司|你们/];
const IMPLIED_TARGET = [/^(?:这个|那个|这|那|它|这样|那样|这件事|那件事)/, /当前异常|本次处理|这项处理|目前的问题/];
const URGENCY = [/尽快|加急|加快|提速|抓紧|赶紧|快一些|快点|早点|越快越好|时间很紧|比较着急|催一下|赶着|速度.{0,4}(?:提|加)|等着.{0,8}(?:到货|交付|发货)/];
const DELIVERY_TIME = [/哪天|何时|什么时候|多久|多长|几天|交期|交货日|到货日|预计|周期|时长|时间|排到|节点/];
const DELAY = [/延期|延误|耽搁|拖期|推迟|没有按时|未按时|落后|拖慢|没有准时|拖延/];
const CAUSE = [/为什么|为何|原因|因为什么|哪里造成|什么导致|怎么回事|怎么|查明/];
const RESOLUTION = [/解决|处理好|处理完|处理结果|弄好|搞定|完成|恢复|收尾|维修|返工|整改|彻底解决|能好|变好/];
const TRUST_PAST = [/之前|过去|上次|说好|说过|答应|承诺|没兑现|未兑现|没做到|未做到|没有落实|履行情况|光说不做/];
const TRUST_FUTURE = [/未来|后面|这次|能不能|能否|可以.{0,4}保证|可靠保证|按承诺执行/];
const MATERIAL_GENERAL = [/一般|通常|常见|特点|区别|差异|影响什么|适合|怎么理解|怎么区分|如何比较|行业术语|什么意思|哪些因素/];
const PRODUCT_SPECIFIC = [/这款|该产品|这个型号|当前型号|这件产品|这件货|这个货品|该系列|这批板材|桌面|柜体|你们.{0,6}(?:产品|这款)|材质.{0,4}(?:核实|确认)/];
const ENTERPRISE_SPECIFIC = [/你们|贵司|公司/];
const WARRANTY_OR_POLICY = [/质保|保修|售后保障|政策|标准交期|标准交付|保障范围|责任怎么|由谁负责/];

function any(text: string, patterns: RegExp[]) {
  return patterns.some(pattern => pattern.test(text));
}

function unique<T>(items: T[]) {
  return Array.from(new Set(items));
}

export function extractSalesSemanticFrame(communication: string): SalesSemanticFrame {
  const text = communication.replace(/\s+/g, "");
  const evidence: string[] = [];
  const subjects = unique(SUBJECT_GROUPS.filter(group => any(text, group.patterns)).map(group => {
    evidence.push(group.id);
    return group.subject;
  }));
  const positive = any(text, POSITIVE) && !/不(?:到位|好)|没(?:到位|那么好)|未到位/.test(text) && !any(text, NEGATIVE) && !any(text, NEGATIVE_NEGATION);
  const negative = !any(text, NEGATIVE_NEGATION) && any(text, NEGATIVE);
  const polarity = positive ? "POSITIVE" : negative ? "NEGATIVE" : "NEUTRAL";

  const speechActs: SemanticSpeechAct[] = [];
  if (any(text, QUESTION)) speechActs.push("QUESTION");
  if (any(text, REQUEST)) speechActs.push("REQUEST");
  if (positive) speechActs.push("PRAISE");
  if (negative && (subjects.includes("SERVICE") || /投诉/.test(text))) speechActs.push("COMPLAINT");
  if (negative && !speechActs.includes("COMPLAINT")) speechActs.push("OBJECTION");
  if (any(text, PAST) && /还|仍|至今|进展|处理|解决|兑现|落实/.test(text)) speechActs.push("FOLLOW_UP");
  if (!speechActs.length && /确认|状态|进展|目前|当前|还没|尚未/.test(text)) speechActs.push("STATUS");
  if (!speechActs.length) speechActs.push("UNKNOWN");

  const noBusinessSubject = subjects.length === 0 || !subjects.some(subject => !["HISTORY", "UNKNOWN"].includes(subject));
  const ambiguousReference = any(text, AMBIGUOUS) && noBusinessSubject;
  const inferredSpecificTarget = subjects.includes("DISCOUNT")
    || subjects.includes("PRICE")
    || subjects.includes("MATERIAL")
    || subjects.includes("COMPANY_CAPABILITY")
    || subjects.includes("SERVICE")
    || subjects.includes("CRACK")
    || subjects.includes("QUALITY")
    || subjects.includes("COLOR")
    || subjects.includes("WARRANTY")
    || subjects.includes("RESPONSIBILITY");
  const hasSpecificTarget = any(text, SPECIFIC_TARGET) || inferredSpecificTarget;
  const hasImpliedTarget = any(text, IMPLIED_TARGET);
  let targetSpecificity: SalesSemanticFrame["targetSpecificity"] = ambiguousReference ? "UNKNOWN_TARGET"
    : hasSpecificTarget ? "SPECIFIC_TARGET"
    : hasImpliedTarget ? "IMPLIED_TARGET"
    : "UNKNOWN_TARGET";

  const temporal = any(text, GENERAL_POLICY) ? "GENERAL_POLICY"
    : any(text, PAST) ? "PAST_EVENT"
    : any(text, FUTURE) ? "FUTURE_EXPECTATION"
    : any(text, CURRENT) ? "CURRENT_CASE"
    : "UNSPECIFIED";

  const deliverySemantics: DeliverySemantic[] = [];
  const urgencyNegated = /不需要.{0,4}(?:加快|提速|加急)|无需.{0,4}(?:加快|提速|加急)|不用.{0,4}(?:加快|提速|加急)|(?:进度|速度).{0,4}正常/.test(text);
  if (!urgencyNegated && any(text, URGENCY)) deliverySemantics.push("URGENCY");
  const deliverySubject = subjects.includes("DELIVERY");
  if (deliverySubject && any(text, DELAY) && any(text, CAUSE)) deliverySemantics.push("DELAY_REASON");
  if (!deliverySubject && any(text, RESOLUTION) && any(text, DELIVERY_TIME)) deliverySemantics.push("RESOLUTION_TIME");
  if (deliverySubject && any(text, RESOLUTION) && /解决.{0,6}(?:时间|什么时候|多久)|处理.{0,6}(?:时间|什么时候|多久)/.test(text)) deliverySemantics.push("RESOLUTION_TIME");
  if (deliverySubject && any(text, GENERAL_POLICY) && any(text, DELIVERY_TIME)) deliverySemantics.push("GENERAL_LEAD_TIME");
  if (deliverySubject && !deliverySemantics.includes("GENERAL_LEAD_TIME") && !deliverySemantics.includes("DELAY_REASON") && (any(text, DELIVERY_TIME) || deliverySemantics.includes("URGENCY"))) deliverySemantics.push("CURRENT_DELIVERY_DATE");
  if (deliverySubject && deliverySemantics.some(item => ["CURRENT_DELIVERY_DATE", "GENERAL_LEAD_TIME", "DELAY_REASON"].includes(item))) targetSpecificity = "SPECIFIC_TARGET";
  if (deliverySemantics.includes("RESOLUTION_TIME")) targetSpecificity = "IMPLIED_TARGET";
  if (subjects.includes("COMMITMENT") && targetSpecificity === "UNKNOWN_TARGET") targetSpecificity = "IMPLIED_TARGET";
  if (positive && speechActs.includes("PRAISE")) targetSpecificity = "UNKNOWN_TARGET";
  if (negative && noBusinessSubject) targetSpecificity = "UNKNOWN_TARGET";
  if (deliverySemantics.length === 1 && deliverySemantics[0] === "URGENCY" && noBusinessSubject) targetSpecificity = "UNKNOWN_TARGET";

  const trustSemantics: TrustSemantic[] = [];
  if (subjects.includes("COMMITMENT") && /信|可信|放心|顾虑|光说/.test(text)) trustSemantics.push("TRUST_CONCERN");
  if (subjects.includes("COMMITMENT") && any(text, TRUST_PAST)) trustSemantics.push("PAST_PROMISE_FULFILLMENT");
  if (subjects.includes("COMMITMENT") && any(text, TRUST_FUTURE)) trustSemantics.push("FUTURE_GUARANTEE");

  const materialGeneral = subjects.includes("MATERIAL") && any(text, MATERIAL_GENERAL) && !any(text, PRODUCT_SPECIFIC);
  const productSpecific = subjects.includes("MATERIAL") && any(text, PRODUCT_SPECIFIC);
  if (productSpecific && !subjects.includes("PRODUCT")) subjects.push("PRODUCT");
  const approvedSourceRequired = subjects.includes("COMPANY_CAPABILITY")
    || productSpecific
    || subjects.includes("WARRANTY")
    || (subjects.includes("RESPONSIBILITY") && speechActs.includes("QUESTION") && !subjects.includes("SERVICE"))
    || subjects.includes("DISCOUNT")
    || deliverySemantics.includes("GENERAL_LEAD_TIME")
    || any(text, WARRANTY_OR_POLICY);
  const customerContextRequired = deliverySemantics.some(item => ["CURRENT_DELIVERY_DATE", "DELAY_REASON", "RESOLUTION_TIME"].includes(item))
    || subjects.includes("PRICE")
    || subjects.includes("COMMITMENT")
    || temporal === "PAST_EVENT";
  const groundingRequirement: GroundingRequirement = ambiguousReference || (targetSpecificity === "UNKNOWN_TARGET" && !materialGeneral && !approvedSourceRequired)
    ? "CLARIFICATION_REQUIRED"
    : approvedSourceRequired ? "APPROVED_SOURCE_REQUIRED"
    : materialGeneral ? "GENERAL_KNOWLEDGE_ALLOWED"
    : customerContextRequired ? "CUSTOMER_CONTEXT_REQUIRED"
    : "CLARIFICATION_REQUIRED";
  const approvedSourceGap = groundingRequirement === "APPROVED_SOURCE_REQUIRED";
  const confidence = ambiguousReference ? "LOW"
    : targetSpecificity === "SPECIFIC_TARGET" && subjects.length ? "HIGH"
    : subjects.length || polarity !== "NEUTRAL" || deliverySemantics.length ? "MEDIUM"
    : "LOW";

  return {
    polarity,
    speechActs: unique(speechActs),
    subjects: subjects.length ? unique(subjects) : ["UNKNOWN"],
    temporal,
    confidence,
    groundingRequirement,
    targetSpecificity,
    approvedSourceGap,
    ambiguousReference,
    deliverySemantics: unique(deliverySemantics),
    trustSemantics: unique(trustSemantics),
    evidence: unique(evidence)
  };
}
