import { prisma } from "@/lib/prisma";
import { runDifyAdvisorEntrypoint } from "@/lib/ai/dify-adapter";
import type { AdvisorAnalysis, ArsenalItem, BattleState, Customer, ReplyMode, SalesIntent, SalesSignalAnalysis, SalesSignals } from "@/lib/types";

export const DEFAULT_ENTERPRISE_ID = "enterprise-local";
export const DEFAULT_BUSINESS_PACK_ID = "bp-cnas-sample";
export const FALLBACK_BUSINESS_PACK_ID = "bp-local-default";

type CustomerRow = Awaited<ReturnType<typeof prisma.customer.findFirstOrThrow>>;
type SalesScenario = "first_inquiry" | "objection" | "next_step" | "general";
type ScopedReplyPhrase = { id: string; title: string; content: string };

const SCENARIO_REPLY_PRIORITY: Record<SalesScenario, string[]> = {
  first_inquiry: ["reply-005", "reply-009", "reply-001"],
  objection: ["reply-004", "reply-009", "reply-006"],
  next_step: ["reply-007", "reply-002", "reply-008"],
  general: ["reply-001", "reply-002", "reply-006"]
};

const SIGNAL_ASSET_RELEVANCE: Array<{ enabled: (signals: SalesSignals) => boolean; weight: number; terms: string[] }> = [
  { enabled: signals => signals.pilotIntent, weight: 5, terms: ["基础条件", "评估", "项目", "范围", "清单"] },
  { enabled: signals => signals.investmentResistance, weight: 4, terms: ["区别", "费用", "投入", "价值", "评估"] },
  { enabled: signals => signals.delayIntent, weight: 3, terms: ["区别", "周期", "时间", "影响"] },
  { enabled: signals => signals.timelineIntent, weight: 5, terms: ["周期", "流程", "排期", "阶段"] },
  { enabled: signals => signals.blockerIntent, weight: 6, terms: ["风险", "难点", "短板"] },
  { enabled: signals => signals.ownershipIntent, weight: 5, terms: ["推进计划", "服务方案", "协作", "分工", "责任"] }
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
  if (requested && enabled.some(item => item.id === requested)) return requested;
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
  if (intents.includes("investment_concern")) return "objection";
  if (intents.includes("pilot_start")) return "next_step";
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
    genericFallbackTriggered: !(investmentResistance || delayIntent || pilotIntent || timelineIntent || blockerIntent || ownershipIntent)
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
  return { signals, intents, evidence, confidenceHint: intents.length === 0 ? "none" : intents.length === 1 ? "single" : "combined" };
}

export function detectSalesSignals(communication: string) { return analyzeSalesSignals(communication).signals; }
export function detectSalesIntents(communication: string) { return analyzeSalesSignals(communication).intents; }

function scenarioGuidance(scenario: SalesScenario, customer: Customer, phrases: ScopedReplyPhrase[], intents: SalesIntent[], signals?: SalesSignals) {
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

function buildReply(mode: ReplyMode, customer: Customer, communication: string, scenario: SalesScenario, phrases: ScopedReplyPhrase[], intents: SalesIntent[], signals: SalesSignals) {
  const topic = communication || customer.lastCommunication;
  const guidance = scenarioGuidance(scenario, customer, phrases, intents, signals);
  if (intents.length) {
    const scope = signals.pilotScope ? `${signals.pilotScope}几个项目` : "一小部分候选项目";
    const investment = signals.investmentResistance ? "现在不必直接做全范围投入，可以先把必要性和投入边界判断清楚。" : "";
    const delay = signals.delayIntent ? "如果当前没有客户准入、招投标或具体项目的硬性要求，暂缓本身未必影响现有业务；但未来涉及相应能力要求的机会和准备时间可能顺延，具体影响需要结合业务计划确认。" : "";
    const pilot = signals.pilotIntent ? `${scope}可以作为候选范围先评估，不需要一开始全部铺开。` : "";
    const timeline = signals.timelineIntent ? "周期取决于申请范围、当前基础和需要补齐的差距，现在不能直接承诺固定时间；完成基础评估后，可以给出阶段安排和关键节点。" : "";
    const blockers = signals.blockerIntent ? `主要要先看${customer.obstacle.replace(/待核对$/, "")}，确认哪些已经具备、哪些需要补齐，再按影响程度排计划。` : "";
    const ownership = signals.ownershipIntent ? "您这边建议明确一位业务负责人牵头，并邀请相关技术负责人参与，必要时由管理层确认资源和范围；我们负责范围梳理、资料预审、问题清单和推进计划。" : "";
    const action = signals.timelineIntent || signals.blockerIntent || signals.ownershipIntent
      ? "您先提供拟申请项目清单和现有资料目录，我们约30分钟确认范围，随后给出阶段安排、问题清单和双方责任清单。"
      : signals.pilotIntent
      ? `您先提供${signals.pilotScope || "候选"}项目清单、人员情况和设备台账，我们用基础条件评估表做一次轻量判断，约30分钟确认范围，再决定今年启动还是以后准备。`
      : "我们可以先核对业务目标和现有基础，再给出是否启动及分阶段投入建议。";
    if (mode === "short") return `${customer.contact}，${investment}${delay}${pilot}${timeline}${blockers}${ownership}${action}`;
    if (mode === "detailed") return `${customer.contact}，${investment}${delay}${pilot}\n\n${timeline}${blockers}\n\n${ownership}${action}`;
    return `${customer.contact}，${investment}${delay}${pilot}${timeline}\n\n${blockers}${ownership}${action}`;
  }
  if (scenario === "first_inquiry") {
    if (mode === "short") return `${customer.contact}，CMA 更偏资质认定，CNAS 更强调实验室能力认可。您已有 CMA 是基础，但还要结合拟申请项目核对人员、设备、方法和体系运行证据。我先发区别说明和首次沟通清单，确认范围后再判断是否适合启动。`;
    if (mode === "detailed") return `${customer.contact}，针对“${topic}”，建议先把三个问题讲清：一是 CNAS 证明的是实验室在特定范围内持续提供有效结果的能力，不等同于已有 CMA；二是是否适合要落到具体检测项目，不能笼统判断；三是启动前要核对人员授权、设备校准、方法验证、质量控制、原始记录和体系运行。\n\n下一步先用《CNAS与CMA区别说明》统一认知，再用首次沟通问题清单确认申请目标、首批项目、现有资料和决策人，最后用自查表判断差距。您确认后由销售人工发送资料并预约基础评估。`;
    return `${customer.contact}，您已有 CMA 是很好的基础，但 CNAS 关注的是具体检测范围内的人员能力、设备环境、方法验证、质量控制和持续运行证据。它能帮助您把“哪些项目具备被认可的能力”讲清楚，但不能只凭 CMA 直接判断已准备充分。\n\n建议先确认拟申请的检测项目和使用目标，再用区别说明、首次沟通清单和申请条件自查表做一次基础判断；确认适合后再排正式推进计划。`;
  }
  if (scenario === "objection") {
    if (mode === "short") return `${customer.contact}，您对投入的顾虑很合理。CNAS 是否现在做、费用是否值得，不能靠承诺结果判断，要先看申请范围、项目数量、现有体系成熟度和整改工作量。我建议先做一次轻量评估，把必要性、差距和分阶段投入算清楚后再决定。`;
    if (mode === "detailed") return `${customer.contact}，您关心的其实是两件事：现在做 CNAS 是否必要，以及报价对应了哪些工作。已有 CMA 不代表 CNAS 所需的人员授权、设备校准、方法验证、质量控制和体系运行证据已经完整；但如果申请目标和范围不清，也不应该直接投入。\n\n建议先确认 CNAS 对当前业务目标的作用，再把费用拆到申请范围、项目数量、体系成熟度、支持深度和整改工作量。我们可以先用基础条件评估表做轻量诊断，形成“已有基础、必须补齐、可后置”三类事项，再给出分阶段投入建议。不能承诺固定周期或结果，但可以把每一项投入的依据和风险讲清楚。`;
    return `${customer.contact}，您觉得报价高、又不能承诺周期和结果，这个顾虑是合理的。是否值得现在投入，建议先看申请范围和业务目标，再核对现有 CMA 体系中哪些人员、设备、方法和运行证据可以复用，哪些确实需要补齐。\n\n费用通常受项目数量、体系成熟度、支持深度和整改工作量影响。下一步不建议直接谈“做或不做”，而是先用基础条件评估表做一次轻量判断，把必要性、差距和分阶段投入列清楚，再决定是否启动。`;
  }
  if (scenario === "next_step") {
    if (mode === "short") return `${customer.contact}，可以马上进入准备：先确认微生物和理化的首批项目清单及双方负责人；贵方整理人员授权、设备校准、方法验证、质量控制和体系运行资料；我们收到清单后做预审，并共同确定第一次正式评估时间。`;
    if (mode === "detailed") return `${customer.contact}，既然已决定先推进微生物和理化项目，下一步建议按四步走：\n1. 确认首批项目、方法标准、场地设备和内部负责人；\n2. 贵方按前期资料清单整理人员授权、设备校准、方法验证、质量控制、原始记录及体系运行证据；\n3. 我们依据基础条件评估表做预审，标出可复用资料、缺口和优先级；\n4. 双方确认范围和资料完成度后，预约第一次正式评估并形成推进计划。\n\n我先把前期资料清单、基础条件评估表和服务推进计划整理给您，销售人工确认后发送；收到首批项目清单即可协调评估时间。`;
    return `${customer.contact}，既然已经确定从微生物和理化项目开始，建议先把意向转成一份可执行清单：第一，确认首批项目、方法标准和双方负责人；第二，贵方准备人员授权、设备校准、方法验证、质量控制、原始记录和体系运行资料；第三，我们按基础条件评估表预审资料并标出缺口。\n\n完成首批项目和资料清单确认后，就可以预约第一次正式评估。我们先发送前期资料清单、基础条件评估表和推进计划，您确认负责人和可配合时间即可。`;
  }
  if (mode === "short") {
    return `${customer.contact}，我先按您现在关心的“${customer.coreNeed}”帮您判断：这一步建议先确认${customer.obstacle}，再决定推进节奏。我可以先发您一份匹配资料，您看完后我们再把下一步排清楚。`;
  }
  if (mode === "detailed") {
    return `${customer.contact}，我理解您这次主要在确认“${topic}”。结合目前信息，我的判断是：您现在处在${customer.stage === "new" ? "初步了解和条件判断阶段" : customer.stage === "deep_following" ? "持续推进阶段" : "风险确认和决策停滞阶段"}，核心关注点是“${customer.coreNeed}”，当前阻碍是“${customer.obstacle}”。\n\n建议先不要直接承诺周期、费用或结果，而是先把${customer.obstacle}对应的事实补齐，再用资料和清单做一次基础判断。需要特别注意：${customer.risk}。\n\n下一步我建议：${customer.nextAction}。我会把相关资料和跟进建议整理好，您确认后再人工发送给客户。`;
  }
  return `${customer.contact}，您这个问题我建议先分两步看：第一，确认当前基础和客户真实关注点，也就是“${customer.coreNeed}”；第二，针对“${customer.obstacle}”补齐关键信息后，再判断周期、费用或方案。\n\n目前比较稳妥的沟通策略是：${customer.stakeholderRead}。需要避免的是：${customer.risk}。我建议下一步先做“${customer.nextAction}”，同时发一份匹配资料给客户做参考。`;
}

export function analyzeCommunication(customer: Customer, communication: string, arsenalIds: string[], phrases: ScopedReplyPhrase[] = [], providedSignalAnalysis?: SalesSignalAnalysis): AdvisorAnalysis {
  const signalAnalysis = providedSignalAnalysis ?? analyzeSalesSignals(communication);
  const semanticSignals = signalAnalysis.signals;
  const detectedIntents = signalAnalysis.intents;
  const scenario = identifySalesScenario(communication, detectedIntents);
  const guidance = scenarioGuidance(scenario, customer, phrases, detectedIntents, semanticSignals);
  const replies = {
    short: buildReply("short", customer, communication, scenario, phrases, detectedIntents, semanticSignals),
    standard: buildReply("standard", customer, communication, scenario, phrases, detectedIntents, semanticSignals),
    detailed: buildReply("detailed", customer, communication, scenario, phrases, detectedIntents, semanticSignals)
  } satisfies Record<ReplyMode, string>;
  return {
    detectedIntents,
    semanticSignals,
    signalEvidence: signalAnalysis.evidence,
    signalConfidenceHint: signalAnalysis.confidenceHint,
    summary: communication || customer.lastCommunication,
    customerState: `${customer.stage}：${customer.coreNeed}`,
    realNeed: guidance.realNeed,
    relationshipRead: customer.stakeholderRead,
    cooperationStage: customer.stage,
    possibility: guidance.possibility,
    risks: [customer.risk, "不要自动发送客户消息；不要承诺包过、固定费用或固定拿证时间。", "回复和资料必须由销售人工确认后再使用。"],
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

export async function analyzeCustomer(input: { customerId: string; communication: string; businessPackId?: string }) {
  const businessPackId = await resolveBusinessPackId(input.businessPackId);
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
  const scopedPhrases = SCENARIO_REPLY_PRIORITY[scenario].map(id => phrases.find(item => item.id === id)).filter((item): item is ScopedReplyPhrase => Boolean(item));
  const localAnalysis = analyzeCommunication(customer, input.communication, recommendedArsenalIds, scopedPhrases, signalAnalysis);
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
  return entrypoint.analysis;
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
