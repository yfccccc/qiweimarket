import { prisma } from "@/lib/prisma";
import type { AdvisorAnalysis, BattleState, Customer } from "@/lib/types";

function toCustomer(item: Awaited<ReturnType<typeof prisma.customer.findFirstOrThrow>>): Customer {
  return {
    id: item.id,
    name: item.name,
    contact: item.contact,
    enterprise: "本地验收企业",
    stage: item.stage as Customer["stage"],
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

export async function getBattleState(): Promise<BattleState> {
  const [customers, arsenal, records] = await Promise.all([
    prisma.customer.findMany({ where: { businessPackId: "bp-local-default" }, orderBy: { name: "asc" } }),
    prisma.arsenalItem.findMany({ where: { businessPackId: "bp-local-default", status: "published" }, orderBy: { title: "asc" } }),
    prisma.battleRecord.findMany({ where: { businessPackId: "bp-local-default" }, orderBy: { createdAt: "desc" } })
  ]);
  return {
    customers: customers.map(toCustomer),
    arsenal: arsenal.map(item => ({
      id: item.id,
      title: item.title,
      category: item.category,
      description: item.description,
      script: item.script,
      stage: item.category as BattleState["arsenal"][number]["stage"]
    })),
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

export function analyzeCommunication(customer: Customer, communication: string, arsenalIds: string[]): AdvisorAnalysis {
  return {
    summary: communication || customer.lastCommunication,
    realNeed: customer.coreNeed,
    relationshipRead: customer.stakeholderRead,
    cooperationStage: customer.stage,
    possibility: customer.stage === "new" ? "需要先补齐信息" : customer.stage === "deep_following" ? "有明确推进机会" : "需要先降低决策风险",
    risks: [customer.risk, "所有回复必须人工确认后再使用。"],
    strategy: customer.nextAction,
    recommendedReply: `您好，关于“${customer.coreNeed}”，建议先不要直接下结论。我们可以基于当前资料和沟通记录，先确认关键条件、主要风险和下一步动作，再决定是否进入正式评估。`,
    recommendedAction: customer.nextAction,
    recommendedArsenalIds: arsenalIds
  };
}

export async function analyzeCustomer(customerId: string, communication: string) {
  const customerRow = await prisma.customer.findFirst({ where: { id: customerId, businessPackId: "bp-local-default" } });
  if (!customerRow) throw new Error("客户不存在");
  const customer = toCustomer(customerRow);
  const arsenal = await prisma.arsenalItem.findMany({ where: { businessPackId: customerRow.businessPackId, category: customer.stage, status: "published" } });
  return analyzeCommunication(customer, communication, arsenal.map(item => item.id));
}

export async function saveBattleRecord(input: {
  customerId: string;
  operator: string;
  originalCommunication: string;
  finalReply: string;
  arsenalIds: string[];
  actionTaken: string;
  nextAction: string;
  followUpAt: string;
}) {
  const analysis = await analyzeCustomer(input.customerId, input.originalCommunication);
  const followUpAt = input.followUpAt ? new Date(input.followUpAt) : null;
  return prisma.$transaction(async tx => {
    const customerRow = await tx.customer.findFirstOrThrow({ where: { id: input.customerId, businessPackId: "bp-local-default" } });
    const record = await tx.battleRecord.create({ data: {
      customerId: input.customerId,
      businessPackId: customerRow.businessPackId,
      operator: input.operator,
      originalCommunication: input.originalCommunication,
      analysisJson: JSON.stringify(analysis),
      finalReply: input.finalReply,
      arsenalIdsJson: JSON.stringify(input.arsenalIds),
      actionTaken: input.actionTaken,
      nextAction: input.nextAction,
      followUpAt
    } });
    await tx.customer.update({
      where: { id: input.customerId },
      data: { lastCommunication: input.originalCommunication, nextAction: input.nextAction, nextFollowUpAt: followUpAt }
    });
    return {
      ...record,
      analysis,
      arsenalIds: input.arsenalIds,
      followUpAt: record.followUpAt?.toISOString() ?? "",
      createdAt: record.createdAt.toISOString()
    };
  });
}
