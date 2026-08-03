import { prisma } from "@/lib/prisma";
import { runDifyAdvisorEntrypoint } from "@/lib/ai/dify-adapter";
import type { AdvisorAnalysis, BattleState, Customer, ReplyMode } from "@/lib/types";

export const DEFAULT_ENTERPRISE_ID = "enterprise-local";
export const DEFAULT_BUSINESS_PACK_ID = "bp-cnas-sample";
export const FALLBACK_BUSINESS_PACK_ID = "bp-local-default";

type CustomerRow = Awaited<ReturnType<typeof prisma.customer.findFirstOrThrow>>;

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

function buildReply(mode: ReplyMode, customer: Customer, communication: string) {
  const topic = communication || customer.lastCommunication;
  if (mode === "short") {
    return `${customer.contact}，我先按您现在关心的“${customer.coreNeed}”帮您判断：这一步建议先确认${customer.obstacle}，再决定推进节奏。我可以先发您一份匹配资料，您看完后我们再把下一步排清楚。`;
  }
  if (mode === "detailed") {
    return `${customer.contact}，我理解您这次主要在确认“${topic}”。结合目前信息，我的判断是：您现在处在${customer.stage === "new" ? "初步了解和条件判断阶段" : customer.stage === "deep_following" ? "持续推进阶段" : "风险确认和决策停滞阶段"}，核心关注点是“${customer.coreNeed}”，当前阻碍是“${customer.obstacle}”。\n\n建议先不要直接承诺周期、费用或结果，而是先把${customer.obstacle}对应的事实补齐，再用资料和清单做一次基础判断。需要特别注意：${customer.risk}。\n\n下一步我建议：${customer.nextAction}。我会把相关资料和跟进建议整理好，您确认后再人工发送给客户。`;
  }
  return `${customer.contact}，您这个问题我建议先分两步看：第一，确认当前基础和客户真实关注点，也就是“${customer.coreNeed}”；第二，针对“${customer.obstacle}”补齐关键信息后，再判断周期、费用或方案。\n\n目前比较稳妥的沟通策略是：${customer.stakeholderRead}。需要避免的是：${customer.risk}。我建议下一步先做“${customer.nextAction}”，同时发一份匹配资料给客户做参考。`;
}

export function analyzeCommunication(customer: Customer, communication: string, arsenalIds: string[]): AdvisorAnalysis {
  const replies = {
    short: buildReply("short", customer, communication),
    standard: buildReply("standard", customer, communication),
    detailed: buildReply("detailed", customer, communication)
  } satisfies Record<ReplyMode, string>;
  return {
    summary: communication || customer.lastCommunication,
    customerState: `${customer.stage}：${customer.coreNeed}`,
    realNeed: customer.coreNeed,
    relationshipRead: customer.stakeholderRead,
    cooperationStage: customer.stage,
    possibility: customer.stage === "new" ? "客户仍在判断是否启动，需要降低理解成本并收集基础信息。" : customer.stage === "deep_following" ? "客户已有推进意愿，适合把资料、预算和时间表组织成下一步动作。" : "客户存在顾虑或停滞，需要先拆解风险，避免强推承诺。",
    risks: [customer.risk, "不要自动发送客户消息；不要承诺包过、固定费用或固定拿证时间。", "回复和资料必须由销售人工确认后再使用。"],
    strategy: `先复述客户关注点，再确认${customer.obstacle}，随后用匹配资料支撑判断，最后落到下一步：${customer.nextAction}`,
    recommendedReply: replies.standard,
    replies,
    recommendedAction: customer.nextAction,
    recommendedArsenalIds: arsenalIds
  };
}

export async function analyzeCustomer(input: { customerId: string; communication: string; businessPackId?: string }) {
  const businessPackId = await resolveBusinessPackId(input.businessPackId);
  const row = await prisma.customer.findFirst({ where: { id: input.customerId, enterpriseId: DEFAULT_ENTERPRISE_ID, businessPackId } });
  if (!row) throw new Error("客户不存在或不属于当前 BusinessPack");
  const customer = toCustomer(row);
  const arsenal = await prisma.arsenalItem.findMany({
    where: { enterpriseId: DEFAULT_ENTERPRISE_ID, businessPackId, status: "published" },
    take: 4,
    orderBy: { title: "asc" }
  });
  const localAnalysis = analyzeCommunication(customer, input.communication, arsenal.map(item => item.id));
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
