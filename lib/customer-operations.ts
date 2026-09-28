import { prisma } from "@/lib/prisma";
import { parseArsenalSolutionContent } from "@/lib/arsenal-solution";
import { recommendArsenalForCustomer, withArsenalSalesScenes } from "@/lib/arsenal-recommendation";
import { arsenalResourceUrl, resolveOrCreateDefaultBusinessPackId } from "@/lib/battle-store";
import { availableArsenalWhere } from "@/lib/integration/arsenal-access";
import { isCustomerSendableScript } from "@/lib/internal-metadata-guard";
import { buildCustomerRuleAdvice } from "@/lib/customer-ai-advice";
import { emptyFollowupAnalysis, type FollowupFields } from "@/lib/sales/conversation";
import { SalesFlowError } from "@/lib/sales/api-error";

type CustomerActor = {
  enterpriseId: string;
  userId: string;
  userName: string;
};

export type CustomerProfileInput = {
  name: string;
  contact: string;
  coreNeed: string;
  obstacle: string;
  stakeholderRead: string;
  lastCommunication: string;
  risk: string;
  opportunity: string;
  nextAction: string;
  nextFollowUpAt: string;
  currentStageId: string;
  tagIds: string[];
};

export type ManualFollowupInput = {
  content: string;
  actionTaken: string;
  nextAction: string;
  followUpAt: string;
  currentStageId: string;
  arsenalIds?: string[];
};

function bounded(value: unknown, maximum: number, label: string, required = false) {
  if (typeof value !== "string") throw new SalesFlowError("INVALID_INPUT", 400, `${label}格式无效`);
  const result = value.trim();
  if (required && !result) throw new SalesFlowError("INVALID_INPUT", 400, `请填写${label}`);
  if (result.length > maximum) throw new SalesFlowError("INVALID_INPUT", 400, `${label}最多${maximum}字`);
  return result;
}

function optionalDate(value: string, label: string) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new SalesFlowError("INVALID_INPUT", 400, `${label}无效`);
  return date;
}

function uniqueIds(value: unknown, label: string) {
  if (!Array.isArray(value) || value.some(item => typeof item !== "string" || !item || item.length > 128)) {
    throw new SalesFlowError("INVALID_INPUT", 400, `${label}无效`);
  }
  return Array.from(new Set(value));
}

export function parseCustomerProfileInput(value: unknown): CustomerProfileInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new SalesFlowError("INVALID_INPUT", 400, "客户档案无效");
  const input = value as Record<string, unknown>;
  return {
    name: bounded(input.name, 120, "客户名称", true),
    contact: bounded(input.contact, 120, "联系人"),
    coreNeed: bounded(input.coreNeed, 2_000, "核心需求"),
    obstacle: bounded(input.obstacle, 2_000, "主要障碍"),
    stakeholderRead: bounded(input.stakeholderRead, 2_000, "关键人物判断"),
    lastCommunication: bounded(input.lastCommunication, 2_000, "最近沟通"),
    risk: bounded(input.risk, 2_000, "风险"),
    opportunity: bounded(input.opportunity, 2_000, "机会"),
    nextAction: bounded(input.nextAction, 2_000, "下一步动作"),
    nextFollowUpAt: bounded(input.nextFollowUpAt, 80, "下次跟进时间"),
    currentStageId: bounded(input.currentStageId, 128, "客户推进阶段"),
    tagIds: uniqueIds(input.tagIds, "客户标签")
  };
}

export function parseManualFollowupInput(value: unknown): ManualFollowupInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new SalesFlowError("INVALID_INPUT", 400, "跟进内容无效");
  const input = value as Record<string, unknown>;
  return {
    content: bounded(input.content, 4_000, "本次跟进", true),
    actionTaken: bounded(input.actionTaken, 1_500, "实际动作"),
    nextAction: bounded(input.nextAction, 2_000, "下一步动作", true),
    followUpAt: bounded(input.followUpAt, 80, "下次跟进时间"),
    currentStageId: bounded(input.currentStageId, 128, "客户推进阶段"),
    arsenalIds: uniqueIds(input.arsenalIds ?? [], "销售武器")
  };
}

const profileInclude = {
  currentStage: { select: { id: true, value: true, label: true, enabled: true } },
  tagAssignments: {
    include: { tag: { select: { id: true, name: true, description: true, enabled: true } } },
    orderBy: { tag: { name: "asc" as const } }
  }
};

export async function readCustomerProfile(enterpriseId: string, customerId: string) {
  const customer = await prisma.customer.findFirst({
    where: { id: customerId, enterpriseId, businessPack: { enabled: true } },
    include: profileInclude
  });
  if (!customer) throw new SalesFlowError("CUSTOMER_NOT_FOUND", 404, "客户不存在或不属于当前企业");
  const [stages, tags, weapons] = await Promise.all([
    prisma.stageOption.findMany({
      where: { enterpriseId },
      orderBy: [{ enabled: "desc" }, { sortOrder: "asc" }, { label: "asc" }],
      select: { id: true, value: true, label: true, description: true, goal: true, enabled: true }
    }),
    prisma.customerTag.findMany({
      where: { enterpriseId },
      orderBy: [{ enabled: "desc" }, { name: "asc" }],
      select: { id: true, name: true, description: true, enabled: true }
    }),
    prisma.arsenalItem.findMany({
      where: {
        enterpriseId,
        businessPackId: customer.businessPackId,
        ...availableArsenalWhere()
      },
      orderBy: [{ relatedStage: { sortOrder: "asc" } }, { title: "asc" }],
      take: 200,
      select: {
        id: true,
        title: true,
        category: true,
        description: true,
        script: true,
        contentJson: true,
        status: true,
        sourceAssetId: true,
        relatedStageId: true,
        relatedStage: { select: { value: true, label: true } }
      }
    })
  ]);
  const weaponOptions = weapons.map(({ contentJson, script, relatedStage, ...weapon }) => withArsenalSalesScenes({
    ...weapon,
    ...parseArsenalSolutionContent(contentJson),
    applicableStage: relatedStage?.label ?? "",
    applicableStageCode: relatedStage?.value ?? "",
    script: !weapon.sourceAssetId && isCustomerSendableScript(script) ? script : "",
    url: weapon.sourceAssetId ? "" : arsenalResourceUrl(contentJson),
    selectable: !weapon.sourceAssetId
  }));
  const recommendationContext = {
    stageCode: customer.currentStage?.value ?? customer.stage,
    stageLabel: customer.currentStage?.label ?? customer.stage,
    currentStageId: customer.currentStage?.id ?? "",
    coreNeed: customer.coreNeed,
    obstacle: customer.obstacle,
    stakeholderRead: customer.stakeholderRead,
    lastCommunication: customer.lastCommunication,
    risk: customer.risk,
    opportunity: customer.opportunity,
    nextAction: customer.nextAction
  };
  const recommendation = recommendArsenalForCustomer(recommendationContext, weaponOptions);
  const ruleAdvice = buildCustomerRuleAdvice({
    customerId: customer.id,
    businessPackId: customer.businessPackId,
    customerName: customer.name,
    ...recommendationContext
  }, recommendation);
  return {
    customer: {
      id: customer.id,
      businessPackId: customer.businessPackId,
      name: customer.name,
      contact: customer.contact,
      coreNeed: customer.coreNeed,
      obstacle: customer.obstacle,
      stakeholderRead: customer.stakeholderRead,
      lastCommunication: customer.lastCommunication,
      risk: customer.risk,
      opportunity: customer.opportunity,
      nextAction: customer.nextAction,
      nextFollowUpAt: customer.nextFollowUpAt?.toISOString() ?? "",
      lastFollowUpAt: customer.lastFollowUpAt?.toISOString() ?? "",
      legacyStage: customer.stage,
      currentStage: customer.currentStage,
      tags: customer.tagAssignments.map(item => item.tag)
    },
    options: {
      stages,
      tags,
      weapons: weaponOptions
    },
    recommendation,
    adviceFingerprint: ruleAdvice.contextFingerprint,
    ruleAdvice
  };
}

export async function createCustomer(actor: CustomerActor, input: {
  name: string;
  contact: string;
  currentConcern: string;
  wecomExternalUserId?: string;
}) {
  return prisma.$transaction(async tx => {
    const businessPackId = await resolveOrCreateDefaultBusinessPackId(actor.enterpriseId, tx);
    const firstStage = await tx.stageOption.findFirst({
      where: { enterpriseId: actor.enterpriseId, enabled: true },
      orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
      select: { id: true, value: true }
    });
    return tx.customer.create({
      data: {
        enterpriseId: actor.enterpriseId,
        businessPackId,
        currentStageId: firstStage?.id ?? null,
        wecomExternalUserId: input.wecomExternalUserId || null,
        source: input.wecomExternalUserId ? "wecom" : "manual",
        createdAt: new Date(),
        createdByUserId: actor.userId,
        name: input.name,
        contact: input.contact || "联系人待补充",
        stage: firstStage?.value ?? "new",
        coreNeed: input.currentConcern || "核心需求待确认",
        obstacle: "主要障碍待确认",
        stakeholderRead: "关键人物待确认",
        lastCommunication: input.currentConcern,
        risk: "风险待确认",
        opportunity: "机会待确认",
        nextAction: "完成第一次客户沟通判断"
      },
      select: { id: true, businessPackId: true }
    });
  });
}

export async function updateLegacyCustomerSummary(enterpriseId: string, customerId: string, input: {
  facts: string;
  needs: string;
  risk: string;
  commitments: string;
}) {
  await prisma.$transaction(async tx => {
    const customer = await tx.customer.findFirst({ where: { id: customerId, enterpriseId }, select: { id: true } });
    if (!customer) throw new SalesFlowError("CUSTOMER_NOT_FOUND", 404, "客户不存在或不属于当前企业");
    await tx.customer.update({ where: { id: customer.id }, data: {
      lastCommunication: input.facts,
      coreNeed: input.needs,
      risk: input.risk,
      nextAction: input.commitments
    } });
  });
  return readCustomerProfile(enterpriseId, customerId);
}

export async function updateCustomerProfile(enterpriseId: string, customerId: string, input: CustomerProfileInput) {
  const nextFollowUpAt = optionalDate(input.nextFollowUpAt, "下次跟进时间");
  await prisma.$transaction(async tx => {
    const customer = await tx.customer.findFirst({
      where: { id: customerId, enterpriseId },
      select: { id: true, currentStageId: true }
    });
    if (!customer) throw new SalesFlowError("CUSTOMER_NOT_FOUND", 404, "客户不存在或不属于当前企业");

    const existingAssignments = await tx.customerTagAssignment.findMany({
      where: { enterpriseId, customerId }, select: { tagId: true }
    });
    const existingTagIds = new Set(existingAssignments.map(item => item.tagId));
    const selectedTags = input.tagIds.length ? await tx.customerTag.findMany({
      where: { id: { in: input.tagIds }, enterpriseId }, select: { id: true, enabled: true }
    }) : [];
    if (selectedTags.length !== input.tagIds.length || selectedTags.some(tag => !tag.enabled && !existingTagIds.has(tag.id))) {
      throw new SalesFlowError("INVALID_TAG", 400, "客户标签不存在、已停用或不属于当前企业");
    }

    const stage = input.currentStageId ? await tx.stageOption.findFirst({
      where: { id: input.currentStageId, enterpriseId }, select: { id: true, value: true, enabled: true }
    }) : null;
    if (input.currentStageId && (!stage || (!stage.enabled && stage.id !== customer.currentStageId))) {
      throw new SalesFlowError("INVALID_STAGE", 400, "客户推进阶段不存在、已停用或不属于当前企业");
    }

    await tx.customer.update({ where: { id: customer.id }, data: {
      name: input.name,
      contact: input.contact || "联系人待补充",
      coreNeed: input.coreNeed,
      obstacle: input.obstacle,
      stakeholderRead: input.stakeholderRead,
      lastCommunication: input.lastCommunication,
      risk: input.risk,
      opportunity: input.opportunity,
      nextAction: input.nextAction,
      nextFollowUpAt,
      currentStageId: stage?.id ?? null,
      ...(stage ? { stage: stage.value } : {})
    } });
    await tx.customerTagAssignment.deleteMany({
      where: { enterpriseId, customerId, ...(input.tagIds.length ? { tagId: { notIn: input.tagIds } } : {}) }
    });
    if (input.tagIds.length) {
      await tx.customerTagAssignment.createMany({
        data: input.tagIds.map(tagId => ({ enterpriseId, customerId, tagId })),
        skipDuplicates: true
      });
    }
  });
  return readCustomerProfile(enterpriseId, customerId);
}

function manualFollowupFields(content: string, nextAction: string): FollowupFields {
  return {
    summary: content,
    project: "",
    requirements: "",
    quantities: "",
    budget: "",
    timing: "",
    commitments: "",
    objections: "",
    stakeholders: "",
    decisions: "",
    nextAction
  };
}

export async function createManualFollowup(actor: CustomerActor, customerId: string, input: ManualFollowupInput) {
  const followUpAt = optionalDate(input.followUpAt, "下次跟进时间");
  const requestedArsenalIds = input.arsenalIds ?? [];
  return prisma.$transaction(async tx => {
    const customer = await tx.customer.findFirst({
      where: { id: customerId, enterpriseId: actor.enterpriseId, businessPack: { enabled: true } },
      select: { id: true, businessPackId: true, currentStageId: true }
    });
    if (!customer) throw new SalesFlowError("CUSTOMER_NOT_FOUND", 404, "客户不存在或不属于当前企业");
    const stage = input.currentStageId ? await tx.stageOption.findFirst({
      where: { id: input.currentStageId, enterpriseId: actor.enterpriseId },
      select: { id: true, value: true, label: true, enabled: true }
    }) : null;
    if (input.currentStageId && (!stage || (!stage.enabled && stage.id !== customer.currentStageId))) {
      throw new SalesFlowError("INVALID_STAGE", 400, "客户推进阶段不存在、已停用或不属于当前企业");
    }
    const weapons = requestedArsenalIds.length ? await tx.arsenalItem.findMany({
      where: {
        id: { in: requestedArsenalIds },
        enterpriseId: actor.enterpriseId,
        businessPackId: customer.businessPackId,
        sourceAssetId: null,
        ...availableArsenalWhere()
      },
      select: { id: true }
    }) : [];
    if (weapons.length !== requestedArsenalIds.length) {
      throw new SalesFlowError("INVALID_ARSENAL", 400, "销售武器不存在、不可用或不属于当前企业");
    }
    const arsenalIds = requestedArsenalIds.filter(id => weapons.some(weapon => weapon.id === id));
    const actionTaken = input.actionTaken || "手工记录客户跟进";
    const recordedAction = arsenalIds.length ? `${actionTaken}；已人工引用武器` : actionTaken;
    const now = new Date();
    const analysis = emptyFollowupAnalysis(manualFollowupFields(input.content, input.nextAction));
    const record = await tx.battleRecord.create({ data: {
      customerId: customer.id,
      businessPackId: customer.businessPackId,
      operator: actor.userName,
      originalCommunication: input.content,
      analysisJson: JSON.stringify({ ...analysis, manualFollowup: true }),
      finalReply: "",
      arsenalIdsJson: JSON.stringify(arsenalIds),
      actionTaken: recordedAction,
      nextAction: input.nextAction,
      followUpAt,
      createdAt: now
    } });
    await tx.customer.update({ where: { id: customer.id }, data: {
      lastCommunication: input.content,
      lastFollowUpAt: now,
      nextAction: input.nextAction,
      nextFollowUpAt: followUpAt,
      ...(stage ? { currentStageId: stage.id, stage: stage.value } : {})
    } });
    return {
      record: {
        id: record.id,
        customerId: record.customerId,
        operator: record.operator,
        originalCommunication: record.originalCommunication,
        analysis,
        finalReply: record.finalReply,
        arsenalIds,
        actionTaken: record.actionTaken,
        nextAction: record.nextAction,
        followUpAt: record.followUpAt?.toISOString() ?? "",
        createdAt: record.createdAt.toISOString()
      },
      customer: {
        id: customer.id,
        nextAction: input.nextAction,
        nextFollowUpAt: followUpAt?.toISOString() ?? "",
        lastFollowUpAt: now.toISOString(),
        currentStage: stage ? { id: stage.id, value: stage.value, label: stage.label } : null
      }
    };
  });
}
