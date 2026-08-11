import { prisma } from "@/lib/prisma";
import { runDifyAdvisorEntrypoint } from "@/lib/ai/dify-adapter";
import type { AdvisorAnalysis, AdvisorDomain, ArsenalItem, BattleState, Customer, ReplyMode, SalesIntent, SalesSignalAnalysis, SalesSignals } from "@/lib/types";

export const DEFAULT_ENTERPRISE_ID = "enterprise-local";
export const DEFAULT_BUSINESS_PACK_ID = "bp-cnas-sample";
export const FALLBACK_BUSINESS_PACK_ID = "bp-local-default";
export const SALES_BUSINESS_PACK_ID = "bp-sales-sample";

type CustomerRow = Awaited<ReturnType<typeof prisma.customer.findFirstOrThrow>>;
type SalesScenario = "first_inquiry" | "objection" | "next_step" | "general";
type ScopedReplyPhrase = { id: string; title: string; content: string };

const SCENARIO_REPLY_PRIORITY: Record<SalesScenario, string[]> = {
  first_inquiry: ["reply-005", "reply-009", "reply-001"],
  objection: ["reply-004", "reply-009", "reply-006"],
  next_step: ["reply-007", "reply-002", "reply-008"],
  general: ["reply-001", "reply-002", "reply-006"]
};

const SALES_REPLY_PRIORITY: Record<SalesScenario, string[]> = {
  first_inquiry: ["sales-reply-general", "sales-reply-material"],
  objection: ["sales-reply-price", "sales-reply-general"],
  next_step: ["sales-reply-delivery", "sales-reply-quality"],
  general: ["sales-reply-general", "sales-reply-quality", "sales-reply-delivery"]
};

const CNAS_DOMAIN_TERMS = ["CNAS", "CMA", "检测", "认证", "实验室", "资质", "能力范围", "评审", "校准", "拿证"];

export function advisorDomainForBusinessPack(businessPackId: string): AdvisorDomain {
  if (businessPackId === DEFAULT_BUSINESS_PACK_ID) return "cnas";
  if (businessPackId === SALES_BUSINESS_PACK_ID) return "sales";
  return "generic_sales";
}

const SIGNAL_ASSET_RELEVANCE: Array<{ enabled: (signals: SalesSignals) => boolean; weight: number; terms: string[] }> = [
  { enabled: signals => signals.pilotIntent, weight: 5, terms: ["基础条件", "评估", "项目", "范围", "清单"] },
  { enabled: signals => signals.investmentResistance, weight: 4, terms: ["区别", "费用", "投入", "价值", "评估"] },
  { enabled: signals => signals.delayIntent, weight: 3, terms: ["区别", "周期", "时间", "影响"] },
  { enabled: signals => signals.timelineIntent, weight: 5, terms: ["周期", "流程", "排期", "阶段"] },
  { enabled: signals => signals.blockerIntent, weight: 6, terms: ["风险", "难点", "短板"] },
  { enabled: signals => signals.ownershipIntent, weight: 5, terms: ["推进计划", "服务方案", "协作", "分工", "责任"] },
  { enabled: signals => signals.priceObjection || signals.selfSupplyComparison, weight: 7, terms: ["价格", "成本", "报价", "自备", "供料", "对比"] },
  { enabled: signals => signals.qualityConcern || signals.colorConsistency || signals.stabilityConcern, weight: 8, terms: ["品质", "质量", "稳定", "色差", "批次", "一致"] },
  { enabled: signals => signals.deliveryIntent || signals.urgencyIntent, weight: 7, terms: ["交期", "交付", "急单", "排期", "现货", "进度"] },
  { enabled: signals => signals.caseRequest || signals.trustConcern, weight: 6, terms: ["案例", "证明", "客户", "信任", "保障"] },
  { enabled: signals => signals.sampleRequest, weight: 6, terms: ["样品", "打样", "样板"] },
  { enabled: signals => signals.materialRequest, weight: 5, terms: ["资料", "目录", "说明", "方案"] }
];

const SCENARIO_ASSET_TERMS: Record<SalesScenario, string[]> = {
  first_inquiry: ["介绍", "区别", "首次", "条件"],
  objection: ["费用", "风险", "评估", "条件"],
  next_step: ["清单", "计划", "评估", "准备"],
  general: ["流程", "风险", "条件", "清单"]
};

function normalizeStage(stage: string): Customer["stage"] {
  if (stage === "deep_following" || stage === "risk_or_stalled") return stage;
  return "new";
}

function toCustomer(item: CustomerRow): Customer {
  return {
    id: item.id,
    name: item.name,
    contact: item.contact,
    enterprise: "本地验收企业",
    stage: normalizeStage(item.stage),
    coreNeed: item.coreNeed,
    obstacle: item.obstacle,
    stakeholderRead: item.stakeholderRead,
    lastCommunication: item.lastCommunication,
    risk: item.risk,
    opportunity: item.opportunity,
    nextAction: item.nextAction,
    nextFollowUpAt: item.nextFollowUpAt?.toISOString() ?? ""
  };
}

async function resolveBusinessPackId(requested?: string) {
  const enabled = await prisma.businessPack.findMany({
    where: { enterpriseId: DEFAULT_ENTERPRISE_ID, enabled: true },
    orderBy: { id: "asc" }
  });
  if (!enabled.length) throw new Error("没有可用 BusinessPack");
  if (requested) {
    if (enabled.some(item => item.id === requested)) return requested;
    throw new Error("BusinessPack 不存在或不可访问");
  }
  if (enabled.some(item => item.id === DEFAULT_BUSINESS_PACK_ID)) return DEFAULT_BUSINESS_PACK_ID;
  if (enabled.some(item => item.id === FALLBACK_BUSINESS_PACK_ID)) return FALLBACK_BUSINESS_PACK_ID;
  return enabled[0].id;
}

export async function getBattleState(requested?: string): Promise<BattleState> {
  const businessPackId = await resolveBusinessPackId(requested);
  const [enterprise, businessPacks, currentBusinessPack, customers, arsenal, records] = await Promise.all([
    prisma.enterprise.findUniqueOrThrow({ where: { id: DEFAULT_ENTERPRISE_ID } }),
    prisma.businessPack.findMany({ where: { enterpriseId: DEFAULT_ENTERPRISE_ID, enabled: true }, orderBy: { id: "asc" } }),
    prisma.businessPack.findUniqueOrThrow({ where: { id: businessPackId } }),
    prisma.customer.findMany({ where: { enterpriseId: DEFAULT_ENTERPRISE_ID, businessPackId }, orderBy: { name: "asc" } }),
    prisma.arsenalItem.findMany({ where: { enterpriseId: DEFAULT_ENTERPRISE_ID, businessPackId, status: "published" }, orderBy: { title: "asc" } }),
    prisma.battleRecord.findMany({ where: { businessPackId }, orderBy: { createdAt: "desc" } })
  ]);
  return {
    enterprise: { id: enterprise.id, name: enterprise.name },
    businessPacks: businessPacks.map(item => ({ id: item.id, name: item.name, enabled: item.enabled })),
    currentBusinessPack: { id: currentBusinessPack.id, name: currentBusinessPack.name, enabled: currentBusinessPack.enabled },
    customers: customers.map(toCustomer),
    arsenal: arsenal.map(item => ({ id: item.id, title: item.title, category: item.category, description: item.description, script: item.script, stage: normalizeStage(item.category) })),
    records: records.map(item => ({
      id: item.id,
      customerId: item.customerId,
      operator: item.operator,
      originalCommunication: item.originalCommunication,
      analysis: JSON.parse(item.analysisJson),
      finalReply: item.finalReply,
      arsenalIds: JSON.parse(item.arsenalIdsJson),
      actionTaken: item.actionTaken,
      nextAction: item.nextAction,
      followUpAt: item.followUpAt?.toISOString() ?? "",
      createdAt: item.createdAt.toISOString()
    }))
  };
}

function identifySalesScenario(communication: string, intents: SalesIntent[]): SalesScenario {
  if (intents.some(intent => ["investment_concern", "price_objection", "comparison", "self_supply_comparison", "budget_concern"].includes(intent))) return "objection";
  if (intents.some(intent => ["pilot_start", "urgency", "delivery_question", "replenishment", "sample_request", "meeting_invitation"].includes(intent))) return "next_step";
  if (/决定推进|下一步|双方.*配合|需要准备|准备哪些|正式评估|开始推进/.test(communication)) return "next_step";
  if (/第一次|初次|了解\s*CNAS|能解决什么|适合哪些|服务内容|什么能力/.test(communication)) return "first_inquiry";
  return "general";
}

function hasAny(text: string, patterns: RegExp[]) {
  return patterns.some(pattern => pattern.test(text));
}

export function analyzeSalesSignals(communication: string): SalesSignalAnalysis {
  const text = communication.replace(/\s+/g, "");
  const investmentSubject = hasAny(text, [/预算|成本|费用|报价|投入|花(?:这|一)?笔?钱|资金|开支|账上|现金流/]);
  const costResistance = investmentSubject && hasAny(text, [/高|贵|大|多|紧|不低|超|压力|承担|追加|又(?:做|搞|投|花)/]);
  const timingResistance = investmentSubject && hasAny(text, [/早|现在|目前|今年|暂时|以后|晚些|过段时间|明年/]);
  const necessityResistance = hasAny(text, [/有没有必要|是否有必要|值(?:不值|得)?吗|值不值|值得吗|划算吗|非.{0,3}不可|硬性要求|必须(?:现在|马上|今年)?(?:做|办|拿|启动)/]);
  const roiResistance = investmentSubject && hasAny(text, [/回报|收益|值不值|值得|划算|效果/]);
  const investmentNegated = hasAny(text, [/预算.{0,6}不是问题|费用.{0,6}不是问题|成本.{0,6}(?:可接受|没问题)|投入.{0,6}没问题|(?:只是|只想).{0,6}(?:了解|确认).{0,6}(?:预算|费用)|问.{0,6}(?:预算数字|预算金额|费用数字)/]);
  const investmentResistance = !investmentNegated && (costResistance || timingResistance || necessityResistance || roiResistance);

  const futureTiming = hasAny(text, [/明年|以后|晚(?:几个月|些|点)|过段时间|延后|推迟|往后|缓一缓|等等再说|先等等/]);
  const deferAction = hasAny(text, [/(?:不|先不|暂不|暂时不)(?:做|办|拿|启动|推进)|再(?:做|办|拿|启动|推进)|今年.{0,8}(?:不做|不启动|不拿)/]);
  const lowUrgency = hasAny(text, [/不急|非.{0,3}不可|不是硬性要求|没有硬性要求|还用不到|目前没.{0,4}要求|现在没.{0,4}要求|不(?:是|算)必须/]);
  const delayImpactQuestion = hasAny(text, [/(?:不做|不启动|晚.{0,4}做|延后).{0,6}(?:影响|问题|关系)/]);
  const delayIntent = futureTiming || deferAction || lowUrgency || delayImpactQuestion;

  const reducedScope = hasAny(text, [/小范围|一小部分|部分(?:项目|范围)?|几个项目|几项|一批|一个领域|一个方向|一个检测方向|最急的.{0,4}项目|全范围|微生物/]);
  const stagedStart = hasAny(text, [/(?:先|只|从).{0,10}(?:做|跑|试|选|开始|启动|验证)|先(?:拿|选)?几个项目(?:呢|吗|吧|？)?|试(?:一)?试|试点|看看效果|不(?:想|要).{0,10}(?:全做|全范围|铺开|一次做完)/]);
  const pilotIntent = reducedScope && stagedStart;
  const pilotScopeMatch = pilotIntent ? text.match(/先从([^，。？！]{1,12}?)(?:做|开始|启动)|先拿([^，。？！]{1,12}?)(?:几个项目|项目)/) : null;
  const pilotScope = pilotScopeMatch?.[1] || pilotScopeMatch?.[2] || undefined;

  const durationConcept = hasAny(text, [/周期|工期|排期|多长时间|几个月|多少天|多久|什么时候|何时|年底|年内|月底|节点|阶段|进度/]);
  const completionConcept = hasAny(text, [/下来|拿到|完成|做完|推进完|结束|来得及|怎么排|耗时|赶上|交付/]);
  const speedConcept = hasAny(text, [/最快|加快|赶|速度|快一点|提速/]);
  const timelineIntent = (durationConcept && (completionConcept || /几|多少|怎么|哪|吗|？/.test(text))) || speedConcept || /(?:时间|排期|进度).{0,8}(?:安排|计划|怎么走|如何走|怎么排|如何排)/.test(text);
  const timelineQuestionType = !timelineIntent ? undefined
    : /来得及|赶上|年底|年内|月底/.test(text) ? "deadline_feasibility" as const
    : speedConcept ? "speed" as const
    : /节点|阶段|排期|进度|怎么排/.test(text) ? "milestone" as const
    : "overall_duration" as const;

  const problemConcept = hasAny(text, [/卡点|卡(?:在|住|壳)|难点|短板|问题|风险|麻烦|障碍|坑|返工|拖进度|耽误|过不了|不满足|缺口|薄弱|需要补/]);
  const problemInquiry = hasAny(text, [/什么|哪些|哪里|哪块|在哪|怎么避免|提前解决|需要补|容易|可能/]);
  const blockerIntent = problemConcept && problemInquiry;
  const blockerFocus = !blockerIntent ? undefined
    : /人员|授权|能力|负责人/.test(text) ? "people" as const
    : /设备|校准|仪器/.test(text) ? "equipment" as const
    : /方法|验证|确认/.test(text) ? "method" as const
    : /体系|运行/.test(text) ? "system" as const
    : /资料|记录|文件/.test(text) ? "documentation" as const
    : "unknown" as const;

  const actorConcept = hasAny(text, [/谁|哪(?:个|些)人|人员|负责人|质量负责人|主任|老板|管理层|你们|我们|双方|两边/]);
  const responsibilityConcept = hasAny(text, [/负责|牵头|配合|对接|分工|参与|准备|盯进度|跟进|安排|职责|责任|边界/]);
  const ownershipIntent = actorConcept && responsibilityConcept;

  const priceObjection = hasAny(text, [/(?:价格|报价|费用|成本).{0,8}(?:高|贵|不低|超预算|有压力)/, /(?:太贵|有点贵|价格高|报价高)/]);
  const comparisonIntent = hasAny(text, [/比价|对比|比较|别家|其他供应商|哪家更|划算/]);
  const selfSupplyComparison = hasAny(text, [/自备料|自己备料|自己供料|自供料|材料自己(?:买|做|准备|提供)/]);
  const qualityConcern = hasAny(text, [/品质|质量|品控|稳定性/]);
  const colorConsistency = hasAny(text, [/色差|颜色.{0,5}(?:一致|稳定)|批次.{0,5}(?:颜色|色差)/]);
  const stabilityConcern = hasAny(text, [/不稳定|稳定性|稳定交付|交付稳定|批次稳定/]);
  const deliveryIntent = hasAny(text, [/交期|交货|交付|到货|排期|发货|多久能(?:做|到|交)|什么时候能(?:做|到|交)/]);
  const urgencyIntent = hasAny(text, [/急单|比较急|很急|着急|赶时间|尽快|马上要|快一点|加急/]);
  const replenishmentIntent = hasAny(text, [/补单|追加订单|返单|加单|续单/]);
  const caseRequest = hasAny(text, [/案例|同类客户|客户实例|成功经验|做过.{0,6}(?:吗|没有)/]);
  const trustConcern = hasAny(text, [/不信任|不放心|担心|顾虑|踩过坑|失败经历|出过问题|之前.{0,10}(?:问题|失败|不稳定)/]);
  const existingSupplier = hasAny(text, [/已有供应商|现有供应商|现在的供应商|固定供应商|别家|其他供应商/]);
  const deferralIntent = hasAny(text, [/暂时不考虑|先不考虑|以后再说|过段时间再说|先放一放|晚点再看/]);
  const browseIntent = hasAny(text, [/先看看|先了解|了解一下|随便看看|先发来看看/]);
  const quoteRequest = hasAny(text, [/报价|报个价|价格表|多少钱|询价/]) && !priceObjection;
  const sampleRequest = hasAny(text, [/样品|寄样|打样|样板|试样/]);
  const materialRequest = hasAny(text, [/要资料|发资料|资料发|产品资料|目录|说明书|方案发/]);
  const meetingInvitation = hasAny(text, [/邀约|约个时间|约一下|见面|到店|上门|电话沟通|开会|会议/]);
  const decisionMakerIntent = hasAny(text, [/决策人|谁拍板|谁决定|老板决定|负责人决定|内部审批/]);
  const budgetConcern = hasAny(text, [/预算|预算有限|超预算|成本压力|资金压力/]);
  const milestoneIntent = hasAny(text, [/时间节点|关键节点|里程碑|月底|年底|上线时间|开业时间|投产时间/]);

  const signals: SalesSignals = {
    investmentResistance,
    investmentResistanceType: roiResistance ? "roi" : costResistance ? "cost" : timingResistance ? "timing" : necessityResistance ? "necessity" : undefined,
    delayIntent,
    urgencyLevel: delayIntent ? "low" : undefined,
    pilotIntent,
    pilotScope,
    timelineIntent,
    timelineQuestionType,
    blockerIntent,
    blockerFocus,
    ownershipIntent,
    priceObjection,
    comparisonIntent,
    selfSupplyComparison,
    qualityConcern,
    colorConsistency,
    stabilityConcern,
    deliveryIntent,
    urgencyIntent,
    replenishmentIntent,
    caseRequest,
    trustConcern,
    existingSupplier,
    deferralIntent,
    browseIntent,
    quoteRequest,
    sampleRequest,
    materialRequest,
    meetingInvitation,
    decisionMakerIntent,
    budgetConcern,
    milestoneIntent,
    genericFallbackTriggered: !(investmentResistance || delayIntent || pilotIntent || timelineIntent || blockerIntent || ownershipIntent || priceObjection || comparisonIntent || selfSupplyComparison || qualityConcern || colorConsistency || stabilityConcern || deliveryIntent || urgencyIntent || replenishmentIntent || caseRequest || trustConcern || existingSupplier || deferralIntent || browseIntent || quoteRequest || sampleRequest || materialRequest || meetingInvitation || decisionMakerIntent || budgetConcern || milestoneIntent)
  };
  const intents: SalesIntent[] = [];
  const evidence: SalesSignalAnalysis["evidence"] = {};
  const add = (enabled: boolean, intent: SalesIntent, features: string[]) => {
    if (!enabled) return;
    intents.push(intent);
    evidence[intent] = features;
  };
  add(signals.investmentResistance, "investment_concern", [signals.investmentResistanceType ?? "general_resistance"]);
  add(signals.delayIntent, "delay_impact", [signals.urgencyLevel === "low" ? "low_urgency_or_deferral" : "deferral"]);
  add(signals.pilotIntent, "pilot_start", [signals.pilotScope ? "explicit_scope_reduction" : "scope_reduction"]);
  add(signals.timelineIntent, "timeline_question", [signals.timelineQuestionType ?? "timeline"]);
  add(signals.blockerIntent, "blocker_question", [signals.blockerFocus ?? "unknown"]);
  add(signals.ownershipIntent, "ownership_question", ["actor_and_responsibility"]);
  add(signals.priceObjection, "price_objection", ["price_resistance"]);
  add(signals.comparisonIntent, "comparison", ["supplier_or_cost_comparison"]);
  add(signals.selfSupplyComparison, "self_supply_comparison", ["customer_supplied_material"]);
  add(signals.qualityConcern, "quality_concern", ["quality_stability"]);
  add(signals.colorConsistency, "color_consistency", ["color_difference_or_batch_consistency"]);
  add(signals.stabilityConcern, "stability_concern", ["delivery_or_batch_stability"]);
  add(signals.deliveryIntent, "delivery_question", ["delivery_timing"]);
  add(signals.urgencyIntent, "urgency", ["urgent_order_or_speed"]);
  add(signals.replenishmentIntent, "replenishment", ["repeat_or_additional_order"]);
  add(signals.caseRequest, "case_request", ["reference_case"]);
  add(signals.trustConcern, "trust_concern", ["prior_failure_or_explicit_concern"]);
  add(signals.existingSupplier, "existing_supplier", ["incumbent_supplier"]);
  add(signals.deferralIntent, "deferral", ["explicit_deferral"]);
  add(signals.browseIntent, "browsing", ["early_information_gathering"]);
  add(signals.quoteRequest, "quote_request", ["quote_request"]);
  add(signals.sampleRequest, "sample_request", ["sample_request"]);
  add(signals.materialRequest, "material_request", ["sales_material_request"]);
  add(signals.meetingInvitation, "meeting_invitation", ["meeting_or_call"]);
  add(signals.decisionMakerIntent, "decision_maker", ["decision_authority"]);
  add(signals.budgetConcern, "budget_concern", ["budget_constraint"]);
  add(signals.milestoneIntent, "milestone", ["explicit_time_milestone"]);
  return { signals, intents, evidence, confidenceHint: intents.length === 0 ? "none" : intents.length === 1 ? "single" : "combined" };
}

export function detectSalesSignals(communication: string) { return analyzeSalesSignals(communication).signals; }
export function detectSalesIntents(communication: string) { return analyzeSalesSignals(communication).intents; }

const intentLabels: Record<SalesIntent, string> = {
  investment_concern: "投入必要性与成本边界",
  delay_impact: "暂缓启动的影响",
  pilot_start: "小范围试点启动",
  timeline_question: "周期与关键节点",
  blocker_question: "实施卡点",
  ownership_question: "双方分工",
  price_objection: "价格异议",
  comparison: "方案或供应商比较",
  self_supply_comparison: "自备料比较",
  quality_concern: "品质稳定性",
  color_consistency: "色差与批次一致性",
  stability_concern: "稳定性顾虑",
  delivery_question: "交期与交付",
  urgency: "急单与提速",
  replenishment: "补单",
  case_request: "案例需求",
  trust_concern: "信任与历史风险",
  existing_supplier: "已有供应商",
  deferral: "暂缓考虑",
  browsing: "先了解看看",
  quote_request: "报价需求",
  sample_request: "样品需求",
  material_request: "资料需求",
  meeting_invitation: "邀约沟通",
  decision_maker: "决策人",
  budget_concern: "预算顾虑",
  milestone: "时间节点"
};

function prioritizeIntents(intents: SalesIntent[]) {
  const priority: SalesIntent[] = [
    "urgency", "quality_concern", "delivery_question", "price_objection", "self_supply_comparison",
    "color_consistency", "stability_concern", "trust_concern", "quote_request", "sample_request",
    "material_request", "meeting_invitation", "decision_maker", "budget_concern", "milestone",
    "replenishment", "case_request", "existing_supplier", "deferral", "browsing", "comparison",
    "investment_concern", "delay_impact", "pilot_start", "timeline_question", "blocker_question", "ownership_question"
  ];
  const primaryIntent = priority.find(intent => intents.includes(intent)) ?? intents[0];
  return { primaryIntent, secondaryIntents: intents.filter(intent => intent !== primaryIntent) };
}

function cnasGuidance(scenario: SalesScenario, customer: Customer, phrases: ScopedReplyPhrase[], intents: SalesIntent[], signals?: SalesSignals) {
  const phrase = (id: string) => phrases.find(item => item.id === id)?.content ?? "";
  if (intents.length) return {
    realNeed: [
      signals?.investmentResistance ? "判断当前投入时机、必要性和投入边界" : "",
      signals?.delayIntent ? "确认暂缓启动对业务机会的实际影响" : "",
      signals?.pilotIntent ? `评估是否可从${signals.pilotScope ? `${signals.pilotScope}项目` : "小范围项目"}低风险启动` : "",
      signals?.timelineIntent ? "确认整体推进周期、关键节点和时间确定性" : "",
      signals?.blockerIntent ? "识别实施过程中最可能影响进度的卡点" : "",
      signals?.ownershipIntent ? "明确客户侧、服务侧的牵头人与责任分工" : ""
    ].filter(Boolean).join("；"),
    possibility: [
      signals?.investmentResistance ? "客户对投入有顾虑，但不等于拒绝。" : "",
      signals?.delayIntent ? "当前紧迫度较低，需要结合客户准入、投标和项目要求判断启动时间。" : "",
      signals?.pilotIntent ? "客户主动提出缩小范围，存在用试点推进决策的机会。" : "",
      signals?.timelineIntent ? "客户需要可解释的阶段计划，而不是未经评估的固定周期承诺。" : "",
      signals?.blockerIntent ? "客户正在提前评估实施风险，应把障碍拆成可核对的问题清单。" : "",
      signals?.ownershipIntent ? "客户希望确认协作方式，需要说清参与人和双方边界。" : ""
    ].filter(Boolean).join(""),
    strategy: `${signals?.investmentResistance ? "先回应投入时机和必要性，不急于推动全范围投入。" : ""}${signals?.delayIntent ? "说明暂缓未必影响现有业务，但未来依赖相应能力证明的机会可能顺延，具体影响按业务目标核对。" : ""}${signals?.pilotIntent ? `承接客户的小范围方案，先评估${signals.pilotScope ? `${signals.pilotScope}项目` : "候选项目"}。` : ""}${signals?.timelineIntent ? "周期按范围、基础和整改差距评估后形成阶段安排，不承诺固定时间。" : ""}${signals?.blockerIntent ? `把${customer.obstacle.replace(/待核对$/, "")}核对为问题清单。` : ""}${signals?.ownershipIntent ? "说明客户侧牵头人与服务侧支持边界，形成双方责任清单。" : ""}${phrase("reply-004")}`,
    action: signals?.timelineIntent || signals?.blockerIntent || signals?.ownershipIntent
      ? "客户提供拟申请项目清单和现有资料目录，双方用30分钟确认范围，随后输出阶段安排、问题清单和责任清单"
      : signals?.pilotIntent
      ? `收集${signals.pilotScope || "候选"}项目清单、人员情况和设备台账，用基础条件评估表做轻量评估，30分钟确认范围后再决定启动时间`
      : "确认业务目标、当前基础和投入边界，再形成是否启动及分阶段投入建议"
  };
  if (scenario === "first_inquiry") return {
    realNeed: "理解 CNAS 与 CMA 的差异、适用价值和启动前置条件",
    possibility: "客户处于首次认知阶段，需要先讲清能力认可价值，再用范围和基础条件判断是否启动。",
    strategy: `先回答 CNAS 能解决什么，再确认拟申请检测项目和使用目标；用区别说明、首次沟通清单和自查表降低理解成本。${phrase("reply-005")}`,
    action: "发送《CNAS与CMA区别说明》和首次沟通问题清单，确认拟申请项目、使用目标及现有能力证据"
  };
  if (scenario === "objection") return {
    realNeed: "判断 CNAS 投入是否必要、报价依据是否合理，以及如何降低投入风险",
    possibility: "客户不是单纯拒绝，而是在比较投入与必要性；应先拆清申请范围、目标和现状差距，再讨论费用。",
    strategy: `先认可成本顾虑，不争辩、不承诺结果；把费用拆到申请范围、项目数量、体系成熟度和整改工作量，并先做轻量评估。${phrase("reply-004")}`,
    action: "用基础条件评估表确认申请范围和现状差距，再给出分阶段投入建议与费用依据"
  };
  if (scenario === "next_step") return {
    realNeed: "明确首批申请范围、双方分工、资料清单和首次正式评估安排",
    possibility: "客户已明确推进，应立即把意向转成范围、责任人、资料和时间节点。",
    strategy: `围绕首批项目建立清单：客户准备人员授权、设备校准、方法验证、质量控制和体系运行记录；双方确认范围后预约正式评估。${phrase("reply-007")}`,
    action: "发送前期资料清单和基础条件评估表，确认首批项目、双方负责人，并预约第一次正式评估"
  };
  return {
    realNeed: customer.coreNeed,
    possibility: customer.stage === "new" ? "客户仍在判断是否启动，需要降低理解成本并收集基础信息。" : customer.stage === "deep_following" ? "客户已有推进意愿，适合把资料、预算和时间表组织成下一步动作。" : "客户存在顾虑或停滞，需要先拆解风险，避免强推承诺。",
    strategy: `先复述客户关注点，再确认${customer.obstacle}，随后用匹配资料支撑判断。${phrase("reply-001")}`,
    action: customer.nextAction
  };
}

function buildCnasReply(mode: ReplyMode, customer: Customer, communication: string, scenario: SalesScenario, phrases: ScopedReplyPhrase[], intents: SalesIntent[], signals: SalesSignals) {
  const guidance = cnasGuidance(scenario, customer, phrases, intents, signals);
  const intentText = intents.length ? intents.map(item => intentLabels[item]).join("、") : "需要先补齐基础信息";
  const concern = customer.obstacle.replace(/待核对$/, "");
  const nextAction = guidance.action || customer.nextAction;

  if (mode === "short") {
    if (scenario === "first_inquiry") return `${customer.contact}，CMA 是基础，CNAS 还要看具体申请项目、人员设备和方法证据。您先把拟申请范围发我，我帮您快速判断适不适合启动。`;
    if (scenario === "objection") return `${customer.contact}，您的投入顾虑很合理，先别急着定做不做。我们先做一次轻量评估，把必要性、差距和费用依据看清楚再决定。`;
    if (scenario === "next_step") return `${customer.contact}，可以推进，先确认首批项目和双方负责人。您把项目清单和现有资料发我，我先做预审并排第一次评估时间。`;
    if (intents.length) return `${customer.contact}，这个问题可以先按小范围评估，不急着一次性铺开。您把项目清单和现有资料发我，我先帮您判断下一步怎么走。`;
    return `${customer.contact}，我先按您关心的“${customer.coreNeed}”判断，建议先核对${concern}。确认后我再给您一个更稳的推进建议。`;
  }

  if (mode === "standard") {
    if (scenario === "first_inquiry") return `${customer.contact}，您已有 CMA 是很好的基础，但 CNAS 还要落到具体检测项目，看人员授权、设备校准、方法验证、质控和体系运行证据是否支撑。建议先确认拟申请范围和使用目标，再做一次基础条件判断。这样能先判断是否适合启动，也能避免一开始就把周期和费用说死。您把首批项目发我，我先按清单帮您过一遍。`;
    if (scenario === "objection") return `${customer.contact}，您担心投入和回报是正常的，这一步不建议靠承诺结果来判断。更稳妥的做法是先看申请范围、项目数量、现有体系成熟度和整改工作量，再判断现在做是否值得。我们可以先做一次轻量评估，把“已有基础、必须补齐、可后置”的事项列清楚。这样再谈费用和节奏，会更有依据。`;
    if (scenario === "next_step") return `${customer.contact}，既然已经准备推进，建议先把意向转成可执行清单。第一步确认首批项目、方法标准和双方负责人；第二步整理人员、设备、方法验证、质控和体系运行资料；第三步我们做预审并标出缺口。资料清单确认后，就可以一起排第一次正式评估时间。`;
    return `${customer.contact}，我理解您现在重点想确认${guidance.realNeed || customer.coreNeed}。目前先不要直接承诺固定周期或结果，建议先确认申请范围、现有资料目录和双方负责人，再把${concern}对应的信息核对清楚。下一步可以先做：${nextAction}。我会先做资料预审，把判断依据、基础条件和需要补充的资料整理给您，您确认后再发给客户。`;
  }

  return `${customer.contact}，我理解您主要想确认${intentText}。CNAS 是否适合现在启动，需要结合申请范围、人员设备、方法验证、质控和体系运行证据一起判断，不能只凭单一报价或现有资质下结论。建议先做一次轻量预审，把已有基础、主要缺口和可分阶段推进的部分列清楚，再确定投入和时间安排。您把拟申请项目和现有资料目录发我，我先按清单帮您过一遍，再一起确认下一步。`;
}

function salesGuidance(customer: Customer, intents: SalesIntent[], signals: SalesSignals) {
  const needs = [
    signals.priceObjection ? "价格是否合理" : "",
    signals.selfSupplyComparison ? "自备料与供料方案的整单成本比较" : "",
    signals.urgencyIntent ? "急单能否提速" : "",
    signals.deliveryIntent ? "交期和排期确定性" : "",
    signals.qualityConcern ? "品质稳定性" : "",
    signals.colorConsistency ? "批次色差与颜色一致性" : "",
    signals.stabilityConcern ? "稳定交付" : "",
    signals.trustConcern ? "用可核对证据重建供应信任" : ""
  ].filter(Boolean);
  const realNeed = needs.length ? needs.join("、") : customer.coreNeed;
  const possibility = signals.trustConcern
    ? "客户有过供应商失败经历，继续推进取决于能否给出品质与交付的可核对证据。"
    : signals.priceObjection || signals.selfSupplyComparison
      ? "客户正在比较总成本和执行风险，并非只看单价；只要把供料边界和真实排期算清楚，仍有推进空间。"
      : customer.stage === "risk_or_stalled"
        ? "客户存在明确顾虑，应先补齐证据和边界，不强推承诺。"
        : "客户诉求明确，可以通过一项可执行的下一步继续推进。";
  const strategy = [
    signals.priceObjection ? "先认可价格顾虑，比较整单成本而不是争论单价。" : "",
    signals.selfSupplyComparison ? "把自备料与供料两种方案的材料责任、损耗、品质和进度风险列清楚。" : "",
    signals.urgencyIntent || signals.deliveryIntent ? "先核数量、规格、用料和目标交期，再确认库存、生产与物流排期，不做空口承诺。" : "",
    signals.qualityConcern || signals.colorConsistency ? "用批次控制、留样或样板确认和过程记录说明品质稳定方式。" : "",
    signals.stabilityConcern ? "用可执行的备料、排产和异常沟通节点说明交付保障。" : "",
    signals.trustConcern ? "针对过去失败经历逐项提供可核对证明，避免泛泛保证。" : ""
  ].filter(Boolean).join("");
  const action = signals.priceObjection || signals.selfSupplyComparison || signals.urgencyIntent || signals.deliveryIntent
    ? "收集规格、数量、用料方式和目标交期，人工核对自备料/供料两套成本与最快可承诺排期"
    : signals.qualityConcern || signals.colorConsistency || signals.stabilityConcern || signals.trustConcern
      ? "提供批次一致性、色差控制与交付保障资料，约定样品或首批订单的人工复核节点"
      : customer.nextAction;
  return { realNeed, possibility, strategy: strategy || `先复述客户关注点，再围绕${customer.obstacle}补齐判断依据。`, action, intents };
}

function buildSalesReply(mode: ReplyMode, customer: Customer, guidance: { realNeed: string; action: string }, signals: SalesSignals) {
  const recipient = customer.contact;
  const qualityDelivery = signals.qualityConcern || signals.colorConsistency || signals.stabilityConcern || signals.trustConcern;
  const priceDelivery = signals.priceObjection || signals.selfSupplyComparison || signals.urgencyIntent || (signals.deliveryIntent && !qualityDelivery);
  if (mode === "short") {
    if (priceDelivery) return `${recipient}，价格、自备料和交期可以放在一起算整单成本与风险。您把规格、数量、用料方式和目标交期发我，我马上人工核一下两套方案和最快可承诺排期。`;
    if (qualityDelivery) return `${recipient}，您担心色差和交付不稳定很合理。我们先用批次一致性、色差控制和交付保障资料逐项核对，再约定样品或首批订单的复核节点。`;
    return `${recipient}，我理解您现在重点关注${guidance.realNeed}。您把关键条件发我，我先核清边界和可执行方案，再给您明确答复。`;
  }
  if (mode === "standard") {
    if (priceDelivery) return `${recipient}，您提到的价格、自备料和交期需要放在一起比较。自备料表面上可能更省，但还要把材料适配、损耗、品质责任和进度衔接算进整单成本；急单也要先核库存、生产和物流排期。您把规格、数量、用料方式和目标交期发我，我会人工整理自备料与供料两套方案，并给出能够确认的最快排期。`;
    if (qualityDelivery) return `${recipient}，您之前遇到过色差和交付不稳定，担心品质稳定性很合理。我们不只做口头保证，会把批次一致性、色差控制、留样或样板确认方式，以及备料和排产节点逐项说明。建议先看对应证明资料，再约定样品或首批订单的人工复核标准。这样品质和交付都有明确的核对依据。`;
    return `${recipient}，我理解您现在重点关注${guidance.realNeed}。建议先把规格、数量、目标时间和验收关注点确认清楚，再给出可执行方案，避免在信息不全时承诺价格、品质或交期。下一步我们可以先做：${guidance.action}。`;
  }
  if (priceDelivery) return `${recipient}，您同时关注价格、自备料是否更划算，以及急单交期，这几个问题确实要一起判断。自备料方案需要把材料适配、损耗、品质责任和进度衔接算进去，供料方案则要把材料成本和交付保障说明白。急单能否提速，需要根据规格、数量、现货、生产安排和物流时间人工核实后再承诺。您把规格、数量、用料方式和目标交期发我，我会整理两套可比较方案，并明确各自的成本边界、风险和最快可确认排期，您再决定哪种更合适。`;
  if (qualityDelivery) return `${recipient}，您之前遇到过色差和交付不稳定，所以这次最重要的不是再听一句“没问题”，而是看清可核对的控制方式。我们会说明批次一致性和色差控制节点，确认留样或样板标准，并把备料、排产、发货和异常沟通节点列清楚。建议先查看对应证明资料，再用样品或首批订单设定人工复核标准。这样每一步都有依据，也便于在正式推进前把品质与交付风险降下来。`;
  return `${recipient}，我理解您主要想确认${guidance.realNeed}。我们会先把规格、数量、目标时间和验收关注点核对清楚，再给出可执行方案，不在信息不足时承诺价格、品质或交期。下一步建议先完成：${guidance.action}。您确认关键条件后，我再把方案和依据整理给您。`;
}

export function analyzeCommunication(customer: Customer, communication: string, arsenalIds: string[], phrases: ScopedReplyPhrase[] = [], providedSignalAnalysis?: SalesSignalAnalysis, domain: AdvisorDomain = "cnas"): AdvisorAnalysis {
  const signalAnalysis = providedSignalAnalysis ?? analyzeSalesSignals(communication);
  const semanticSignals = signalAnalysis.signals;
  const detectedIntents = signalAnalysis.intents;
  const { primaryIntent, secondaryIntents } = prioritizeIntents(detectedIntents);
  const scenario = identifySalesScenario(communication, detectedIntents);
  const guidance = domain === "cnas"
    ? cnasGuidance(scenario, customer, phrases, detectedIntents, semanticSignals)
    : salesGuidance(customer, detectedIntents, semanticSignals);
  const replies = {
    short: domain === "cnas" ? buildCnasReply("short", customer, communication, scenario, phrases, detectedIntents, semanticSignals) : buildSalesReply("short", customer, guidance, semanticSignals),
    standard: domain === "cnas" ? buildCnasReply("standard", customer, communication, scenario, phrases, detectedIntents, semanticSignals) : buildSalesReply("standard", customer, guidance, semanticSignals),
    detailed: domain === "cnas" ? buildCnasReply("detailed", customer, communication, scenario, phrases, detectedIntents, semanticSignals) : buildSalesReply("detailed", customer, guidance, semanticSignals)
  } satisfies Record<ReplyMode, string>;
  return {
    detectedIntents,
    primaryIntent,
    secondaryIntents,
    semanticSignals,
    signalEvidence: signalAnalysis.evidence,
    signalConfidenceHint: signalAnalysis.confidenceHint,
    summary: communication || customer.lastCommunication,
    customerState: `${customer.stage}：${customer.coreNeed}`,
    realNeed: guidance.realNeed,
    relationshipRead: customer.stakeholderRead,
    cooperationStage: customer.stage,
    possibility: guidance.possibility,
    risks: domain === "cnas"
      ? [customer.risk, "不要自动发送客户消息；不要承诺包过、固定费用或固定拿证时间。", "回复和资料必须由销售人工确认后再使用。"]
      : [customer.risk, "不要自动发送客户消息；价格、品质和交期须经人工核实后再承诺。", "回复和资料必须由销售人工确认后再使用。"],
    strategy: guidance.strategy,
    recommendedReply: replies.standard,
    replies,
    recommendedAction: guidance.action,
    recommendedArsenalIds: arsenalIds
  };
}

type RankableArsenal = Pick<ArsenalItem, "id" | "title" | "category" | "description" | "script">;

export function rankArsenalForSignals(arsenal: RankableArsenal[], signals: SalesSignals, scenario: SalesScenario = "general") {
  const scenarioTerms = SCENARIO_ASSET_TERMS[scenario];
  return arsenal.map((item, index) => {
    const source = `${item.title} ${item.category} ${item.description} ${item.script}`.toLowerCase();
    let score = 0;
    for (const rule of SIGNAL_ASSET_RELEVANCE) {
      if (!rule.enabled(signals)) continue;
      score += rule.terms.reduce((total, term) => total + (source.includes(term.toLowerCase()) ? rule.weight : 0), 0);
    }
    if (signals.genericFallbackTriggered) score += scenarioTerms.reduce((total, term) => total + (source.includes(term) ? 1 : 0), 0);
    return { id: item.id, index, score };
  }).sort((left, right) => right.score - left.score || left.index - right.index).map(item => item.id);
}

function unauthorizedDomainTerms(analysis: AdvisorAnalysis, communication: string, domain: AdvisorDomain) {
  if (domain === "cnas") return [];
  const rendered = JSON.stringify(analysis);
  return CNAS_DOMAIN_TERMS.filter(term => rendered.includes(term) && !communication.includes(term));
}

export async function analyzeCustomer(input: { customerId: string; communication: string; businessPackId?: string }) {
  const businessPackId = await resolveBusinessPackId(input.businessPackId);
  const domain = advisorDomainForBusinessPack(businessPackId);
  const row = await prisma.customer.findFirst({ where: { id: input.customerId, enterpriseId: DEFAULT_ENTERPRISE_ID, businessPackId } });
  if (!row) throw new Error("客户不存在或不属于当前 BusinessPack");
  const customer = toCustomer(row);
  const signalAnalysis = analyzeSalesSignals(input.communication);
  const semanticSignals = signalAnalysis.signals;
  const detectedIntents = signalAnalysis.intents;
  const scenario = identifySalesScenario(input.communication, detectedIntents);
  const [arsenal, phrases] = await Promise.all([
    prisma.arsenalItem.findMany({ where: { enterpriseId: DEFAULT_ENTERPRISE_ID, businessPackId, status: "published" } }),
    prisma.replyPhrase.findMany({ where: { enterpriseId: DEFAULT_ENTERPRISE_ID, businessPackId, enabled: true }, select: { id: true, title: true, content: true } })
  ]);
  const recommendedArsenalIds = rankArsenalForSignals(arsenal, semanticSignals, scenario);
  const phrasePriority = domain === "cnas"
    ? SCENARIO_REPLY_PRIORITY[scenario]
    : semanticSignals.qualityConcern || semanticSignals.colorConsistency || semanticSignals.stabilityConcern || semanticSignals.trustConcern
      ? ["sales-reply-quality", "sales-reply-delivery", "sales-reply-general"]
      : SALES_REPLY_PRIORITY[scenario];
  const scopedPhrases = phrasePriority.map(id => phrases.find(item => item.id === id)).filter((item): item is ScopedReplyPhrase => Boolean(item));
  const localAnalysis = analyzeCommunication(customer, input.communication, recommendedArsenalIds, scopedPhrases, signalAnalysis, domain);
  localAnalysis.grounding = {
    enterpriseId: DEFAULT_ENTERPRISE_ID,
    businessPackId,
    customerId: customer.id,
    domain,
    customerSource: "database",
    template: domain === "cnas" ? "cnas-advisor-v1" : domain === "sales" ? "sales-advisor-v1" : "generic-sales-v1",
    fallback: domain === "cnas" ? "same-domain-generic-cnas" : "same-domain-generic-sales",
    replyPhraseIds: scopedPhrases.map(item => item.id),
    arsenalIds: arsenal.map(item => item.id)
  };
  const localLeakage = unauthorizedDomainTerms(localAnalysis, input.communication, domain);
  if (localLeakage.length) throw new Error(`BusinessPack grounding violation: ${localLeakage.join(", ")}`);
  const entrypoint = await runDifyAdvisorEntrypoint({
    traceId: `advisor:${businessPackId}:${customer.id}`,
    enterpriseId: DEFAULT_ENTERPRISE_ID,
    businessPackId,
    operatorId: "marketclaw-core",
    customer,
    communication: input.communication,
    allowedDatasetIds: [`business-pack:${businessPackId}`],
    allowedMaterialExternalIds: arsenal.map(item => item.id),
    localAnalysis
  });
  const providerLeakage = unauthorizedDomainTerms(entrypoint.analysis, input.communication, domain);
  return providerLeakage.length ? localAnalysis : entrypoint.analysis;
}

export async function saveBattleRecord(input: {
  businessPackId?: string;
  customerId: string;
  operator: string;
  originalCommunication: string;
  finalReply: string;
  arsenalIds: string[];
  actionTaken: string;
  nextAction: string;
  followUpAt: string;
}) {
  const businessPackId = await resolveBusinessPackId(input.businessPackId);
  const analysis = await analyzeCustomer({ customerId: input.customerId, communication: input.originalCommunication, businessPackId });
  const followUpAt = input.followUpAt ? new Date(input.followUpAt) : null;
  return prisma.$transaction(async tx => {
    const customer = await tx.customer.findFirstOrThrow({ where: { id: input.customerId, enterpriseId: DEFAULT_ENTERPRISE_ID, businessPackId } });
    const allowedArsenal = await tx.arsenalItem.findMany({ where: { id: { in: input.arsenalIds }, enterpriseId: DEFAULT_ENTERPRISE_ID, businessPackId }, select: { id: true } });
    const record = await tx.battleRecord.create({ data: {
      customerId: customer.id,
      businessPackId,
      operator: input.operator,
      originalCommunication: input.originalCommunication,
      analysisJson: JSON.stringify(analysis),
      finalReply: input.finalReply,
      arsenalIdsJson: JSON.stringify(allowedArsenal.map(item => item.id)),
      actionTaken: input.actionTaken,
      nextAction: input.nextAction,
      followUpAt
    } });
    await tx.customer.update({ where: { id: customer.id }, data: { lastCommunication: input.originalCommunication, nextAction: input.nextAction, nextFollowUpAt: followUpAt } });
    return { ...record, analysis, arsenalIds: allowedArsenal.map(item => item.id), followUpAt: record.followUpAt?.toISOString() ?? "", createdAt: record.createdAt.toISOString() };
  });
}
