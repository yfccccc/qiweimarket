import { prisma } from "@/lib/prisma";
import { runDifyAdvisorEntrypoint } from "@/lib/ai/dify-adapter";
import type { AdvisorAnalysis, BattleState, CnasSalesIntent, Customer, ReplyMode } from "@/lib/types";

export const DEFAULT_ENTERPRISE_ID = "enterprise-local";
export const DEFAULT_BUSINESS_PACK_ID = "bp-cnas-sample";
export const FALLBACK_BUSINESS_PACK_ID = "bp-local-default";

type CustomerRow = Awaited<ReturnType<typeof prisma.customer.findFirstOrThrow>>;
type SalesScenario = "first_inquiry" | "objection" | "next_step" | "general";
type ScopedReplyPhrase = { id: string; title: string; content: string };

const SCENARIO_ASSET_PRIORITY: Record<SalesScenario, string[]> = {
  first_inquiry: ["mat-004", "mat-008", "mat-001", "mat-003"],
  objection: ["mat-004", "mat-006", "mat-005", "mat-007"],
  next_step: ["mat-003", "mat-005", "mat-007", "mat-002"],
  general: ["mat-006", "mat-002", "mat-001", "mat-008"]
};

const SCENARIO_REPLY_PRIORITY: Record<SalesScenario, string[]> = {
  first_inquiry: ["reply-005", "reply-009", "reply-001"],
  objection: ["reply-004", "reply-009", "reply-006"],
  next_step: ["reply-007", "reply-002", "reply-008"],
  general: ["reply-001", "reply-002", "reply-006"]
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

function identifySalesScenario(communication: string): SalesScenario {
  const intents = detectCnasSalesIntents(communication);
  if (intents.includes("investment_concern")) return "objection";
  if (intents.includes("pilot_start")) return "next_step";
  if (/决定推进|下一步|双方.*配合|需要准备|准备哪些|正式评估|开始推进/.test(communication)) return "next_step";
  if (/第一次|初次|了解\s*CNAS|能解决什么|适合哪些|服务内容|什么能力/.test(communication)) return "first_inquiry";
  return "general";
}

export function detectCnasSalesIntents(communication: string): CnasSalesIntent[] {
  const intents: CnasSalesIntent[] = [];
  if (/价格|报价|太贵|费用|预算(?:又|也)?不低|成本(?:又|也)?不低|投入(?:有点|比较|这么)?大|老板觉得贵|又要花钱|有没有必要投入/.test(communication)) intents.push("investment_concern");
  if (/今年不做|明年再做|先等等|现在不启动|暂时不启动|不做会有什么影响|不做有什么影响|延后.*影响/.test(communication)) intents.push("delay_impact");
  if (/先做一部分|先从.+开始|小范围|暂时不想全做|先挑几个项目|试点|不要一上来铺|不想全范围/.test(communication)) intents.push("pilot_start");
  return intents;
}

function scenarioGuidance(scenario: SalesScenario, customer: Customer, phrases: ScopedReplyPhrase[], intents: CnasSalesIntent[]) {
  const phrase = (id: string) => phrases.find(item => item.id === id)?.content ?? "";
  if (intents.includes("investment_concern") && intents.includes("delay_impact") && intents.includes("pilot_start")) return {
    realNeed: "同时判断投入必要性、延后启动的影响，以及是否可从微生物等小范围试点",
    possibility: "客户并非拒绝 CNAS，而是希望控制投入、看清延后影响，并用小范围启动降低决策风险。",
    strategy: `先认可预算顾虑；说明今年不启动不会影响现有 CMA 的继续使用，但依赖 CNAS 能力证明的客户机会和项目准备会相应延后，具体影响需结合业务目标确认；支持先评估微生物范围，再决定是否投入。${phrase("reply-004")}`,
    action: "收集微生物项目清单和人员设备台账，做轻量基础条件评估，30分钟确认试点范围后再决定是否正式启动"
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

function buildReply(mode: ReplyMode, customer: Customer, communication: string, scenario: SalesScenario, phrases: ScopedReplyPhrase[], intents: CnasSalesIntent[]) {
  const topic = communication || customer.lastCommunication;
  const guidance = scenarioGuidance(scenario, customer, phrases, intents);
  if (intents.includes("investment_concern") && intents.includes("delay_impact") && intents.includes("pilot_start")) {
    if (mode === "short") return `${customer.contact}，理解您对预算和必要性的顾虑。今年不启动不会影响现有 CMA 的继续使用，但需要 CNAS 能力证明的客户机会和准备进度会相应延后，具体影响还要结合业务目标判断。可以先从微生物范围做轻量评估，确认差距和投入后再决定。`;
    if (mode === "detailed") return `${customer.contact}，刚完成 CMA 后再投入 CNAS，先看必要性很合理。若今年不启动，现有 CMA 的使用本身不受影响；但如果目标客户、项目合作或能力证明需要 CNAS，相应机会和准备进度可能延后。由于目前没有完整业务目标和项目清单，我不建议把影响说成确定损失。\n\n也不需要一开始铺全范围。可以先把微生物作为候选试点，用现有 CMA 资料核对人员授权、设备校准、方法验证、质量控制和运行记录，分清可复用项、必须补齐项和可后置项。\n\n您先给我微生物项目清单和现有人员设备台账，我们用基础条件评估表做一次轻量判断，再用30分钟确认试点范围、小范围启动成本和后续扩项路径，然后决定今年是否正式投入。`;
    return `${customer.contact}，理解，刚做完 CMA 又考虑投入 CNAS，老板肯定会关注预算和投入必要性。今年不启动不会影响现有 CMA 的继续使用；但如果目标客户、合作项目或能力证明需要 CNAS，相关机会和准备进度可能会延后，具体影响要结合您的业务目标和项目清单判断，不能先下确定结论。\n\n我的建议不是马上全范围启动，可以先把微生物作为候选范围，用现有 CMA 资料做一次轻量评估，核对人员授权、设备校准、方法验证和运行记录，看哪些可复用、哪些必须补。您先发我微生物项目清单和人员设备台账，我们约30分钟把范围过一遍，再决定今年是否启动。`;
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

export function analyzeCommunication(customer: Customer, communication: string, arsenalIds: string[], phrases: ScopedReplyPhrase[] = []): AdvisorAnalysis {
  const detectedIntents = detectCnasSalesIntents(communication);
  const scenario = identifySalesScenario(communication);
  const guidance = scenarioGuidance(scenario, customer, phrases, detectedIntents);
  const replies = {
    short: buildReply("short", customer, communication, scenario, phrases, detectedIntents),
    standard: buildReply("standard", customer, communication, scenario, phrases, detectedIntents),
    detailed: buildReply("detailed", customer, communication, scenario, phrases, detectedIntents)
  } satisfies Record<ReplyMode, string>;
  return {
    detectedIntents,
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

export async function analyzeCustomer(input: { customerId: string; communication: string; businessPackId?: string }) {
  const businessPackId = await resolveBusinessPackId(input.businessPackId);
  const row = await prisma.customer.findFirst({ where: { id: input.customerId, enterpriseId: DEFAULT_ENTERPRISE_ID, businessPackId } });
  if (!row) throw new Error("客户不存在或不属于当前 BusinessPack");
  const customer = toCustomer(row);
  const scenario = identifySalesScenario(input.communication);
  const detectedIntents = detectCnasSalesIntents(input.communication);
  const [arsenal, phrases] = await Promise.all([
    prisma.arsenalItem.findMany({ where: { enterpriseId: DEFAULT_ENTERPRISE_ID, businessPackId, status: "published" } }),
    prisma.replyPhrase.findMany({ where: { enterpriseId: DEFAULT_ENTERPRISE_ID, businessPackId, enabled: true }, select: { id: true, title: true, content: true } })
  ]);
  const availableArsenalIds = new Set(arsenal.map(item => item.id));
  const compoundPriority = detectedIntents.includes("investment_concern") && detectedIntents.includes("delay_impact") && detectedIntents.includes("pilot_start")
    ? ["mat-005", "mat-004", "mat-003", "mat-007"]
    : SCENARIO_ASSET_PRIORITY[scenario];
  const recommendedArsenalIds = compoundPriority.filter(id => availableArsenalIds.has(id));
  const scopedPhrases = SCENARIO_REPLY_PRIORITY[scenario].map(id => phrases.find(item => item.id === id)).filter((item): item is ScopedReplyPhrase => Boolean(item));
  const localAnalysis = analyzeCommunication(customer, input.communication, recommendedArsenalIds, scopedPhrases);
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
