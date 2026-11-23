import { createHash } from "node:crypto";
import type { BattleRecord } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseArsenalSolutionContent } from "@/lib/arsenal-solution";
import { recommendArsenalForCustomer, withArsenalSalesScenes } from "@/lib/arsenal-recommendation";
import { arsenalResourceUrl, resolveOrCreateDefaultBusinessPackId } from "@/lib/battle-store";
import { availableArsenalWhere } from "@/lib/integration/arsenal-access";
import { isCustomerSendableScript } from "@/lib/internal-metadata-guard";
import { buildCustomerRuleAdvice } from "@/lib/customer-ai-advice";
import { emptyFollowupAnalysis, type FollowupFields } from "@/lib/sales/conversation";
import { SalesFlowError } from "@/lib/sales/api-error";
import { customerStageLabel, customerStageOrder, customerStageSelect, effectiveCustomerStage } from "@/lib/customer-stage";
import { formalRecordWhere } from "@/lib/customer-report-contract";
import { followupPlanChange, followupRequestDigest, parseFollowupPlanMode, requireMatchingFollowupRetry, type FollowupPlanMode } from "@/lib/followup-confirmation";
import { readConfirmedFollowupFacts } from "@/lib/followup-facts";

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
  requestId?: string;
  expectedOwnerUserId?: string | null;
  content: string;
  summary: string;
  customerConcern: string;
  result: string;
  actionTaken: string;
  nextAction: string;
  followUpAt: string;
  currentStageId: string;
  pendingFacts: string;
  organizedDraftMode: string;
  arsenalIds?: string[];
  adviceDraftId?: string;
  customerResponse?: string;
  contextChange?: string;
  planMode?: FollowupPlanMode;
};

export type AdviceAdoptionInput = {
  contextFingerprint: string;
  followUpAt: string;
};

type AdoptableAdvice = {
  mode: "ai" | "rule";
  currentJudgment: string;
  priorityAction: string;
  reason: string;
  suggestedWording: string;
  nextAction: string;
  contextFingerprint: string;
  missingFields: string[];
  providerCallCount: 0 | 1;
  generatedAt: string;
  fallbackReason?: string;
  weapons: Array<{ id: string; title: string; recommendationReason: string }>;
};

type AdviceCycleFields = AdoptableAdvice & {
  schemaVersion: "marketclaw.customer.advice_cycle.v1";
  source: "customer_active_advice";
  followUpAt: string;
  adoptedAt: string;
};

type AdviceExpectedContext = {
  coreNeed: string;
  obstacle: string;
  stakeholderRead: string;
  lastCommunication: string;
  risk: string;
  opportunity: string;
  nextAction: string;
  legacyStage: string;
  currentStage: { value: string } | null;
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
  const requestId = bounded(input.requestId ?? "", 80, "确认标识");
  if (requestId && !/^[a-zA-Z0-9-]{16,80}$/.test(requestId)) throw new SalesFlowError("INVALID_INPUT", 400, "确认标识无效");
  if (requestId && input.adviceDraftId) throw new SalesFlowError("INVALID_INPUT", 400, "已采用的建议需按原建议单独确认");
  const expectedOwnerUserId = input.expectedOwnerUserId == null ? input.expectedOwnerUserId as null | undefined : bounded(input.expectedOwnerUserId, 128, "计划负责人", true);
  return {
    requestId,
    expectedOwnerUserId,
    content: bounded(input.content, 4_000, "本次跟进", true),
    summary: bounded(input.summary ?? input.content, 1_500, "沟通摘要", true),
    customerConcern: bounded(input.customerConcern ?? "", 1_500, "客户当前关注点"),
    result: bounded(input.result ?? "", 1_500, "本次实际结果", !input.adviceDraftId),
    actionTaken: bounded(input.actionTaken, 1_500, "实际动作", Boolean(requestId && !input.adviceDraftId)),
    nextAction: bounded(input.nextAction ?? "", 2_000, "下一步动作"),
    followUpAt: bounded(input.followUpAt ?? "", 80, "下次跟进时间"),
    currentStageId: bounded(input.currentStageId, 128, "客户推进阶段"),
    pendingFacts: bounded(input.pendingFacts ?? "", 1_500, "待确认事实"),
    organizedDraftMode: bounded(input.organizedDraftMode ?? "manual", 40, "整理方式"),
    arsenalIds: uniqueIds(input.arsenalIds ?? [], "销售武器"),
    adviceDraftId: bounded(input.adviceDraftId ?? "", 128, "建议记录"),
    customerResponse: bounded(input.customerResponse ?? "", 2_000, "客户反馈（尚无反馈请明确填写）", Boolean(requestId)),
    contextChange: bounded(input.contextChange ?? "", 2_000, "当前新变化"),
    planMode: parseFollowupPlanMode(input.planMode)
  };
}

export function parseAdviceAdoptionInput(value: unknown): AdviceAdoptionInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new SalesFlowError("INVALID_INPUT", 400, "采用建议内容无效");
  const input = value as Record<string, unknown>;
  return {
    contextFingerprint: bounded(input.contextFingerprint, 64, "建议上下文", true),
    followUpAt: bounded(input.followUpAt, 80, "计划跟进时间", true)
  };
}

function parseAdviceCycleFields(value: string): AdviceCycleFields | null {
  try {
    const parsed = JSON.parse(value) as AdviceCycleFields;
    if (parsed?.schemaVersion !== "marketclaw.customer.advice_cycle.v1" || parsed.source !== "customer_active_advice") return null;
    if (!parsed.contextFingerprint || !parsed.nextAction || !Array.isArray(parsed.weapons)) return null;
    return parsed;
  } catch {
    return null;
  }
}

const profileInclude = {
  owner: { select: { id: true, name: true, enabled: true } },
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
  const [stages, tags, weapons, activeAdviceDraft, latestCompletedAdviceDraft, latestExecutionRecord, confirmedHistory] = await Promise.all([
    prisma.stageOption.findMany({
      where: { enterpriseId },
      orderBy: customerStageOrder,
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
        relatedStage: { select: { value: true, label: true, enabled: true } }
      }
    }),
    prisma.salesFollowupDraft.findFirst({
      where: { enterpriseId, customerId, status: "pending", sourceHash: { startsWith: "customer-advice:" } },
      orderBy: { createdAt: "desc" },
      select: { id: true, status: true, fieldsJson: true, recordId: true, createdAt: true, resolvedAt: true }
    }),
    prisma.salesFollowupDraft.findFirst({
      where: { enterpriseId, customerId, status: "confirmed", sourceHash: { startsWith: "customer-advice:" } },
      orderBy: { resolvedAt: "desc" },
      select: { id: true, status: true, fieldsJson: true, recordId: true, createdAt: true, resolvedAt: true }
    }),
    prisma.battleRecord.findFirst({
      where: { customerId, customer: { enterpriseId }, AND: [formalRecordWhere()] },
      orderBy: { createdAt: "desc" },
      select: { id: true, originalCommunication: true, actionTaken: true, nextAction: true, createdAt: true }
    }),
    readConfirmedFollowupFacts(prisma, enterpriseId, customerId)
  ]);
  const weaponOptions = weapons.map(({ contentJson, script, relatedStage, ...weapon }) => withArsenalSalesScenes({
    ...weapon,
    ...parseArsenalSolutionContent(contentJson),
    applicableStage: relatedStage?.enabled ? relatedStage.label : "",
    applicableStageCode: relatedStage?.enabled ? relatedStage.value : "",
    relatedStageId: relatedStage?.enabled ? weapon.relatedStageId : null,
    script: !weapon.sourceAssetId && isCustomerSendableScript(script) ? script : "",
    url: weapon.sourceAssetId ? "" : arsenalResourceUrl(contentJson),
    selectable: !weapon.sourceAssetId
  }));
  const currentStage = effectiveCustomerStage(customer.currentStage, customer.stage, stages);
  const stageLabel = customerStageLabel(currentStage, customer.stage);
  const recommendationContext = {
    stageCode: currentStage?.value ?? "",
    stageLabel: currentStage?.label ?? "",
    currentStageId: currentStage?.id ?? "",
    coreNeed: customer.coreNeed,
    obstacle: customer.obstacle,
    stakeholderRead: customer.stakeholderRead,
    lastCommunication: confirmedHistory,
    risk: customer.risk,
    opportunity: customer.opportunity,
    nextAction: customer.nextAction
  };
  const recommendation = recommendArsenalForCustomer(recommendationContext, weaponOptions);
  const ruleAdvice = buildCustomerRuleAdvice({
    customerId: customer.id,
    businessPackId: customer.businessPackId,
    customerName: customer.name,
    ...recommendationContext,
    lastCommunication: "",
    latestExecution: confirmedHistory
  }, recommendation);
  const cycleDraft = activeAdviceDraft ?? latestCompletedAdviceDraft;
  const cycleFields = cycleDraft ? parseAdviceCycleFields(cycleDraft.fieldsJson) : null;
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
      currentStage,
      stageLabel,
      owner: customer.owner,
      tags: customer.tagAssignments.map(item => item.tag)
    },
    options: {
      stages,
      tags,
      weapons: weaponOptions
    },
    recommendation,
    confirmedHistory,
    adviceFingerprint: ruleAdvice.contextFingerprint,
    ruleAdvice,
    latestExecution: latestExecutionRecord ? {
      id: latestExecutionRecord.id,
      summary: latestExecutionRecord.originalCommunication,
      actionTaken: latestExecutionRecord.actionTaken,
      nextAction: latestExecutionRecord.nextAction,
      createdAt: latestExecutionRecord.createdAt.toISOString()
    } : null,
    adviceCycle: cycleDraft && cycleFields ? {
      id: cycleDraft.id,
      status: cycleDraft.status === "pending" ? "adopted" as const : "completed" as const,
      advice: cycleFields,
      recordId: cycleDraft.recordId,
      adoptedAt: cycleDraft.createdAt.toISOString(),
      resolvedAt: cycleDraft.resolvedAt?.toISOString() ?? ""
    } : null
  };
}

export async function adoptCustomerAdvice(actor: CustomerActor, customerId: string, input: AdviceAdoptionInput, advice: AdoptableAdvice, expected: AdviceExpectedContext) {
  const followUpAt = optionalDate(input.followUpAt, "计划跟进时间");
  if (!followUpAt) throw new SalesFlowError("INVALID_INPUT", 400, "请填写计划跟进时间");
  if (input.contextFingerprint !== advice.contextFingerprint) throw new SalesFlowError("ADVICE_STALE", 409, "客户信息已变化，请重新判断后再采用");
  return prisma.$transaction(async tx => {
    const customer = await tx.customer.findFirst({
      where: { id: customerId, enterpriseId: actor.enterpriseId, businessPack: { enabled: true } },
      select: {
        id: true, businessPackId: true, stage: true, coreNeed: true, obstacle: true, stakeholderRead: true,
        lastCommunication: true, risk: true, opportunity: true, nextAction: true, currentStage: { select: customerStageSelect }
      }
    });
    if (!customer) throw new SalesFlowError("CUSTOMER_NOT_FOUND", 404, "客户不存在或不属于当前企业");
    const stages = customer.currentStage ? [] : await tx.stageOption.findMany({ where: { enterpriseId: actor.enterpriseId }, select: customerStageSelect, orderBy: customerStageOrder });
    const stage = effectiveCustomerStage(customer.currentStage, customer.stage, stages);
    const unchanged = customer.coreNeed === expected.coreNeed
      && customer.obstacle === expected.obstacle
      && customer.stakeholderRead === expected.stakeholderRead
      && customer.lastCommunication === expected.lastCommunication
      && customer.risk === expected.risk
      && customer.opportunity === expected.opportunity
      && customer.nextAction === expected.nextAction
      && (stage?.value ?? customer.stage) === (expected.currentStage?.value ?? expected.legacyStage);
    if (!unchanged) throw new SalesFlowError("ADVICE_STALE", 409, "客户信息已变化，请重新判断后再采用");
    const active = await tx.salesFollowupDraft.findFirst({
      where: { enterpriseId: actor.enterpriseId, customerId, status: "pending", sourceHash: { startsWith: "customer-advice:" } },
      orderBy: { createdAt: "desc" }
    });
    if (active) {
      const fields = parseAdviceCycleFields(active.fieldsJson);
      if (fields?.contextFingerprint === advice.contextFingerprint) return { id: active.id, status: "adopted" as const, advice: fields };
      throw new SalesFlowError("ADVICE_ALREADY_ADOPTED", 409, "该客户已有待执行建议，请先记录执行结果");
    }
    const weaponIds = Array.from(new Set(advice.weapons.map(item => item.id)));
    const weapons = weaponIds.length ? await tx.arsenalItem.findMany({
      where: { id: { in: weaponIds }, enterpriseId: actor.enterpriseId, businessPackId: customer.businessPackId, sourceAssetId: null, ...availableArsenalWhere() },
      select: { id: true }
    }) : [];
    if (weapons.length !== weaponIds.length) throw new SalesFlowError("ADVICE_STALE", 409, "建议关联武器已变化，请重新判断后再采用");
    const now = new Date();
    const fields: AdviceCycleFields = {
      schemaVersion: "marketclaw.customer.advice_cycle.v1",
      source: "customer_active_advice",
      currentJudgment: advice.currentJudgment,
      priorityAction: advice.priorityAction,
      reason: advice.reason,
      suggestedWording: advice.suggestedWording,
      nextAction: advice.nextAction,
      contextFingerprint: advice.contextFingerprint,
      mode: advice.mode,
      missingFields: advice.missingFields,
      providerCallCount: advice.providerCallCount,
      generatedAt: advice.generatedAt,
      ...(advice.fallbackReason ? { fallbackReason: advice.fallbackReason } : {}),
      weapons: advice.weapons,
      followUpAt: followUpAt.toISOString(),
      adoptedAt: now.toISOString()
    };
    const draft = await tx.salesFollowupDraft.create({ data: {
      enterpriseId: actor.enterpriseId,
      businessPackId: customer.businessPackId,
      customerId,
      userId: actor.userId,
      sourceHash: `customer-advice:${advice.contextFingerprint}`,
      sourceText: advice.currentJudgment,
      fieldsJson: JSON.stringify(fields),
      status: "pending",
      createdAt: now
    } });
    await tx.customer.update({ where: { id: customer.id }, data: { nextAction: advice.nextAction, nextFollowUpAt: followUpAt } });
    return { id: draft.id, status: "adopted" as const, advice: fields };
  });
}

export async function createCustomer(actor: CustomerActor, input: {
  name: string;
  contact: string;
  customerSource?: string;
  currentConcern: string;
}) {
  return prisma.$transaction(async tx => {
    const businessPackId = await resolveOrCreateDefaultBusinessPackId(actor.enterpriseId, tx);
    const firstStage = await tx.stageOption.findFirst({
      where: { enterpriseId: actor.enterpriseId, enabled: true },
      orderBy: customerStageOrder,
      select: { id: true, value: true }
    });
    return tx.customer.create({
      data: {
        enterpriseId: actor.enterpriseId,
        businessPackId,
        currentStageId: firstStage?.id ?? null,
        source: input.customerSource ? `manual:${input.customerSource}` : "manual",
        createdAt: new Date(),
        createdByUserId: actor.userId,
        ownerUserId: actor.userId,
        name: input.name,
        contact: input.contact,
        stage: firstStage?.value ?? "new",
        coreNeed: input.currentConcern,
        obstacle: "",
        stakeholderRead: "",
        lastCommunication: input.currentConcern,
        risk: "",
        opportunity: "",
        nextAction: ""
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
    const customer = await tx.customer.findFirst({ where: { id: customerId, enterpriseId, businessPack: { enabled: true } }, select: { id: true } });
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
      where: { id: customerId, enterpriseId, businessPack: { enabled: true } },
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
      ...(stage ? { currentStageId: stage.id, stage: stage.value } : {})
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

function savedFollowup(record: BattleRecord, customer: {
  id: string; nextAction: string; nextFollowUpAt: Date | null; lastFollowUpAt: Date | null;
  currentStage: { id: string; value: string; label: string } | null;
}) {
  return {
    record: {
      id: record.id, customerId: record.customerId, operator: record.operator, originalCommunication: record.originalCommunication,
      analysis: emptyFollowupAnalysis(manualFollowupFields(record.originalCommunication, record.nextAction)),
      finalReply: record.finalReply, arsenalIds: JSON.parse(record.arsenalIdsJson) as string[], actionTaken: record.actionTaken,
      nextAction: record.nextAction, followUpAt: record.followUpAt?.toISOString() ?? "", createdAt: record.createdAt.toISOString()
    },
    customer: { ...customer, nextFollowUpAt: customer.nextFollowUpAt?.toISOString() ?? "", lastFollowUpAt: customer.lastFollowUpAt?.toISOString() ?? "" }
  };
}

export async function createManualFollowup(actor: CustomerActor, customerId: string, input: ManualFollowupInput) {
  const requestKey = input.requestId ? `formal-followup-request:${input.requestId}` : "";
  const requestDigest = requestKey ? followupRequestDigest(input) : "";
  return prisma.$transaction(async tx => {
    // The plan snapshot and its updates serialize with other confirmations and reassignment.
    await tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "id" = ${customerId} AND "enterpriseId" = ${actor.enterpriseId} FOR UPDATE`;
    const customer = await tx.customer.findFirst({
      where: { id: customerId, enterpriseId: actor.enterpriseId, businessPack: { enabled: true } },
      select: { id: true, businessPackId: true, currentStageId: true, ownerUserId: true, owner: { select: { name: true } },
        nextAction: true, nextFollowUpAt: true, lastFollowUpAt: true, currentStage: { select: { id: true, value: true, label: true } } }
    });
    if (!customer) throw new SalesFlowError("CUSTOMER_NOT_FOUND", 404, "客户不存在或不属于当前企业");
    const plan = { id: customer.id, nextAction: customer.nextAction, nextFollowUpAt: customer.nextFollowUpAt, lastFollowUpAt: customer.lastFollowUpAt, currentStage: customer.currentStage };
    if (requestKey) {
      const previous = await tx.salesFollowupDraft.findFirst({
        where: { enterpriseId: actor.enterpriseId, businessPackId: customer.businessPackId, customerId, userId: actor.userId, sourceHash: requestKey, status: "confirmed" },
        include: { record: true }
      });
      if (previous?.record) {
        requireMatchingFollowupRetry(JSON.parse(previous.record.analysisJson).confirmationRequestDigest === requestDigest);
        return savedFollowup(previous.record, plan);
      }
    }
    if (input.expectedOwnerUserId !== undefined && input.expectedOwnerUserId !== customer.ownerUserId) {
      throw new SalesFlowError("FOLLOWUP_OWNER_CHANGED", 409, "客户负责人已变更，请核对负责人后重新确认");
    }
    const adviceDraft = input.adviceDraftId ? await tx.salesFollowupDraft.findFirst({
      where: { id: input.adviceDraftId, enterpriseId: actor.enterpriseId, customerId, businessPackId: customer.businessPackId, status: "pending" }
    }) : null;
    if (input.adviceDraftId && !adviceDraft) throw new SalesFlowError("ADVICE_NOT_ACTIVE", 409, "本轮建议已失效，请刷新客户后重试");
    const adviceFields = adviceDraft ? parseAdviceCycleFields(adviceDraft.fieldsJson) : null;
    if (adviceDraft && !adviceFields) throw new SalesFlowError("ADVICE_INVALID", 409, "本轮建议记录无效，请重新判断");
    if (adviceDraft && (!input.customerResponse || !input.contextChange)) {
      throw new SalesFlowError("INVALID_INPUT", 400, "请填写客户回应和当前新变化");
    }
    const planChange = followupPlanChange(input.planMode ?? (adviceDraft && input.nextAction ? "update" : undefined), input.nextAction, input.followUpAt);
    const nextPlan = { nextAction: customer.nextAction, nextFollowUpAt: customer.nextFollowUpAt, ...planChange };
    const content = adviceDraft
      ? `客户回应：${input.customerResponse}\n当前新变化：${input.contextChange}`
      : input.content;
    const requestedArsenalIds = adviceFields ? adviceFields.weapons.map(item => item.id) : (input.arsenalIds ?? []);
    const stage = !adviceDraft && input.currentStageId ? await tx.stageOption.findFirst({
      where: { id: input.currentStageId, enterpriseId: actor.enterpriseId },
      select: { id: true, value: true, label: true, enabled: true }
    }) : null;
    if (!adviceDraft && input.currentStageId && (!stage || (!stage.enabled && stage.id !== customer.currentStageId))) {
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
    const actionTaken = input.actionTaken || adviceFields?.priorityAction || "手工记录客户跟进";
    const recordedAction = arsenalIds.length ? `${actionTaken}；已人工引用武器` : actionTaken;
    const now = new Date();
    const analysis = emptyFollowupAnalysis(manualFollowupFields(content, input.nextAction));
    const record = await tx.battleRecord.create({ data: {
      customerId: customer.id,
      businessPackId: customer.businessPackId,
      operator: actor.userName,
      operatorUserId: actor.userId,
      originalCommunication: content,
      analysisJson: JSON.stringify({
        ...analysis,
        manualFollowup: true,
        organizedFollowup: {
          mode: input.organizedDraftMode,
          summary: input.summary,
          customerConcern: input.customerConcern,
          result: input.result,
          pendingFacts: input.pendingFacts
        },
        ...(requestKey ? { actualContactConfirmed: true, confirmationRequestDigest: requestDigest } : {}),
        ...(input.customerResponse ? { customerResponse: input.customerResponse } : {}),
        nextFollowupOwner: customer.ownerUserId ? { id: customer.ownerUserId, name: customer.owner?.name ?? "" } : null,
        ...(adviceDraft ? {
          adviceCycle: { draftId: adviceDraft.id, contextFingerprint: adviceFields?.contextFingerprint, source: "customer_active_advice" },
          contextChange: input.contextChange
        } : {})
      }),
      finalReply: "",
      arsenalIdsJson: JSON.stringify(arsenalIds),
      actionTaken: recordedAction,
      nextAction: nextPlan.nextAction,
      followUpAt: nextPlan.nextFollowUpAt,
      createdAt: now
    } });
    if (!adviceDraft) {
      await tx.salesFollowupDraft.create({ data: {
        enterpriseId: actor.enterpriseId,
        businessPackId: customer.businessPackId,
        customerId: customer.id,
        userId: actor.userId,
        sourceHash: requestKey || `formal-followup:${record.id}`,
        sourceText: content,
        fieldsJson: JSON.stringify(manualFollowupFields(input.summary, nextPlan.nextAction)),
        status: "confirmed",
        recordId: record.id,
        createdAt: now,
        resolvedAt: now
      } });
    }
    await tx.customer.update({ where: { id: customer.id }, data: {
      lastCommunication: content,
      lastFollowUpAt: now,
      ...planChange,
      ...(stage ? { currentStageId: stage.id, stage: stage.value } : {})
    } });
    if (adviceDraft) {
      const completed = await tx.salesFollowupDraft.updateMany({
        where: { id: adviceDraft.id, status: "pending" },
        data: { status: "confirmed", recordId: record.id, resolvedAt: now }
      });
      if (completed.count !== 1) throw new SalesFlowError("ADVICE_NOT_ACTIVE", 409, "本轮建议已被执行，请刷新客户");
    }
    return savedFollowup(record, {
      ...plan, ...nextPlan, lastFollowUpAt: now,
      currentStage: stage ? { id: stage.id, value: stage.value, label: stage.label } : plan.currentStage
    });
  });
}
