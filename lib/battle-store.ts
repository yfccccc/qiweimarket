import { prisma } from "@/lib/prisma";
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
  const base = `关于“${customer.coreNeed}”，建议先基于现有沟通事实确认关键条件、主要风险和下一步动作。`;
  if (mode === "short") return `${customer.contact}，${base}我先发您匹配资料，发送前由您人工确认。`;
  if (mode === "detailed") return `${customer.contact}，${base}目前问题是“${topic}”。判断是：${customer.stakeholderRead}。需要避免：${customer.risk}。下一步：${customer.nextAction}。这只是销售草稿，不能自动发送。`;
  return `${customer.contact}，${base}建议先补齐“${customer.obstacle}”相关信息，再结合资料和作战记录推进：${customer.nextAction}`;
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
    possibility: customer.stage === "new" ? "需要先补齐信息" : customer.stage === "deep_following" ? "有明确推进机会" : "需要先降低决策风险",
    risks: [customer.risk, "所有回复必须人工确认后再使用，系统不得自动发送。"],
    strategy: customer.nextAction,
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
  return analyzeCommunication(customer, input.communication, arsenal.map(item => item.id));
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
