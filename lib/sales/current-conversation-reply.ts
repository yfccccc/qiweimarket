import { prisma } from "@/lib/prisma";
import { readCustomerProfile } from "@/lib/customer-operations";
import { availableArsenalWhere } from "@/lib/integration/arsenal-access";
import { decryptWecomCredential } from "@/lib/wecom/secret-store";
import {
  callDataZoneProgram,
  DATAZONE_ABILITIES,
  DataZoneError,
  decryptDataZoneSecretKey,
  parseAnalysis,
  parsePreparedMessages,
  safeDataZoneError,
  type DataZoneAnalysis,
  type PreparedMessage
} from "@/lib/wecom/datazone-client";
import { SalesFlowError } from "@/lib/sales/api-error";

type Actor = { enterpriseId: string; userId: string };
type RetainedInput = { expiresAt: number; messages: Array<{ msgid: string; secret_key: string }>; fragments: Array<{ fragment: string; ref_id: string }> };

const retainedInputs = new Map<string, RetainedInput>();
const RETAINED_TTL_MS = 10 * 60_000;

function publicAnalysis(id: string, messageId: string, analysis: DataZoneAnalysis, reused: boolean) {
  return {
    status: "READY" as const,
    smartReplyId: id,
    messageId,
    reused,
    analysis: {
      intentLabel: analysis.intent_label,
      judgment: analysis.judgment,
      recommendedReply: analysis.recommended_reply,
      nextAction: analysis.next_action,
      risk: analysis.risk
    },
    autoChatReadStatus: "PASS_ADAPTER",
    manualPasteRequired: false,
    autoSend: false
  };
}

function parseStored(value: string) {
  try { return JSON.parse(value) as DataZoneAnalysis; }
  catch { throw new SalesFlowError("SMART_REPLY_INVALID", 503, "智能回复结果不可用"); }
}

async function applicationBinding(actor: Actor) {
  const binding = await prisma.wecomEmployeeBinding.findFirst({
    where: { enterpriseId: actor.enterpriseId, userId: actor.userId, authorization: { authorizationStatus: "active", cancelledAt: null } },
    include: { authorization: { select: { agentId: true } } }
  });
  if (!binding) throw new SalesFlowError("MEMBER_FORBIDDEN", 403, "当前成员未绑定有效企业微信身份");
  return binding;
}

async function exactCustomer(actor: Actor, customerId: string, externalUserId: string) {
  const customer = await prisma.customer.findFirst({
    where: { id: customerId, enterpriseId: actor.enterpriseId, wecomExternalUserId: externalUserId, businessPack: { enabled: true } },
    select: { id: true, businessPackId: true, wecomExternalUserId: true }
  });
  if (!customer) throw new SalesFlowError("CONTEXT_CHANGED", 409, "当前企业微信客户与 MarketClaw 客户不一致");
  return customer;
}

function fragment(value: string, refId: string) {
  const normalized = value.replace(/\s+/g, " ").trim().slice(0, 4000);
  return normalized ? { fragment: normalized, ref_id: refId } : null;
}

async function businessFragments(enterpriseId: string, customerId: string) {
  const profile = await readCustomerProfile(enterpriseId, customerId);
  const context = profile.customer;
  const values = [
    fragment(`客户阶段：${context.currentStage?.label ?? context.legacyStage}；核心需求：${context.coreNeed}；主要障碍：${context.obstacle}；关键人物判断：${context.stakeholderRead}；最近沟通：${context.lastCommunication}；风险：${context.risk}；机会：${context.opportunity}；下一步：${context.nextAction}`, "marketclaw-customer-context"),
    fragment(profile.latestExecution ? `最新作战记录：${profile.latestExecution.actionTaken}；${profile.latestExecution.summary}；${profile.latestExecution.nextAction}` : "", "marketclaw-latest-battle-record"),
    fragment(`当前经营建议：${profile.ruleAdvice.currentJudgment}；${profile.ruleAdvice.priorityAction}；${profile.ruleAdvice.reason}；${profile.ruleAdvice.nextAction}`, "marketclaw-current-advice")
  ];
  const [knowledge, weapons, followup] = await Promise.all([
    prisma.knowledgeSource.findMany({
      where: { enterpriseId, businessPackId: context.businessPackId, lifecycle: { in: ["active", "published", "imported"] } },
      select: { id: true, name: true, normalizedText: true }, orderBy: { updatedAt: "desc" }, take: 6
    }),
    prisma.arsenalItem.findMany({
      where: { enterpriseId, businessPackId: context.businessPackId, ...availableArsenalWhere() },
      select: { id: true, title: true, description: true, script: true }, orderBy: { title: "asc" }, take: 8
    }),
    prisma.salesFollowupDraft.findFirst({
      where: { enterpriseId, customerId, status: "confirmed" }, select: { fieldsJson: true }, orderBy: { resolvedAt: "desc" }
    })
  ]);
  values.push(fragment(followup?.fieldsJson || "", "marketclaw-latest-followup"));
  for (const item of knowledge) values.push(fragment(`企业知识《${item.name}》：${item.normalizedText}`, `knowledge-${item.id}`));
  for (const item of weapons) values.push(fragment(`武器《${item.title}》：${item.description}；可用话术：${item.script}`, `weapon-${item.id}`));
  return values.filter((item): item is { fragment: string; ref_id: string } => Boolean(item)).slice(0, 30);
}

async function startAnalysisWithKeys(corpId: string, resultId: string, messageId: string, decrypted: RetainedInput["messages"], fragments: RetainedInput["fragments"]) {
  const started = await callDataZoneProgram(corpId, DATAZONE_ABILITIES.start, {
    action: "start_analysis",
    model_ability_id: process.env.WECOM_DATAZONE_MODEL_ABILITY_ID || "marketclaw_smart_reply_model_v1",
    model_id: process.env.WECOM_DATAZONE_MODEL_ID || undefined,
    knowledge_base_id: process.env.WECOM_DATAZONE_KNOWLEDGE_BASE_ID || undefined,
    messages: decrypted,
    retrieved_knowledge_list: fragments
  });
  if (started.status !== "ANALYSIS_STARTED" || typeof started.jobid !== "string") throw new DataZoneError("DATAZONE_START_FAILED");
  retainedInputs.set(resultId, { expiresAt: Date.now() + RETAINED_TTL_MS, messages: decrypted, fragments });
  await prisma.wecomSmartReplyResult.update({ where: { id: resultId }, data: { status: "pending", jobId: started.jobid, analysisJson: "{}" } });
  return { status: "ANALYZING" as const, smartReplyId: resultId, messageId, autoChatReadStatus: "PASS_ADAPTER", manualPasteRequired: false, autoSend: false };
}

async function startAnalysis(corpId: string, resultId: string, messageId: string, messages: PreparedMessage[], fragments: RetainedInput["fragments"]) {
  const decrypted = messages.map(item => ({ msgid: item.msgid, secret_key: decryptDataZoneSecretKey(item) }));
  return startAnalysisWithKeys(corpId, resultId, messageId, decrypted, fragments);
}

async function pollPending(corpId: string, pending: { id: string; messageId: string; jobId: string | null }) {
  if (!pending.jobId) throw new DataZoneError("DATAZONE_JOB_MISSING");
  const value = parseAnalysis(await callDataZoneProgram(corpId, DATAZONE_ABILITIES.result, { action: "get_analysis", jobid: pending.jobId }));
  if (value.status === "pending") return { status: "ANALYZING" as const, smartReplyId: pending.id, messageId: pending.messageId, autoChatReadStatus: "PASS_ADAPTER", manualPasteRequired: false, autoSend: false };
  const updated = await prisma.wecomSmartReplyResult.update({ where: { id: pending.id }, data: { status: "ready", jobId: null, analysisJson: JSON.stringify(value.analysis) } });
  return publicAnalysis(updated.id, updated.messageId, value.analysis, false);
}

export async function currentConversationReply(actor: Actor, input: { customerId: string; externalUserId: string; regenerate?: boolean }) {
  const customer = await exactCustomer(actor, input.customerId, input.externalUserId);
  const binding = await applicationBinding(actor);
  const latest = await prisma.wecomSmartReplyResult.findFirst({ where: { enterpriseId: actor.enterpriseId, customerId: customer.id }, orderBy: { createdAt: "desc" } });
  let claimedNotificationId = "";
  try {
    if (input.regenerate) {
      if (!latest || latest.status !== "ready") throw new SalesFlowError("REGENERATE_UNAVAILABLE", 409, "当前回复尚不能重新生成");
      const retained = retainedInputs.get(latest.id);
      if (!retained || retained.expiresAt <= Date.now()) throw new SalesFlowError("REGENERATE_UNAVAILABLE", 409, "消息密钥已安全释放，请等待客户新消息");
      return startAnalysisWithKeys(binding.corpId, latest.id, latest.messageId, retained.messages, retained.fragments);
    }
    if (latest?.status === "pending") return pollPending(binding.corpId, latest);
    const notification = await prisma.wecomDataZoneNotification.findFirst({
      where: { enterpriseId: actor.enterpriseId, corpId: binding.corpId, status: "pending", receivedAt: { gt: new Date(Date.now() - 10 * 60_000) } },
      orderBy: { receivedAt: "desc" }
    });
    if (!notification) return latest?.status === "ready"
      ? publicAnalysis(latest.id, latest.messageId, parseStored(latest.analysisJson), true)
      : { status: "WAITING_FOR_CUSTOMER_MESSAGE" as const, autoChatReadStatus: "READY", manualPasteRequired: false, autoSend: false };
    const claimed = await prisma.wecomDataZoneNotification.updateMany({ where: { id: notification.id, status: "pending" }, data: { status: "processing", claimedAt: new Date(), errorCode: null } });
    if (claimed.count !== 1) return { status: "ANALYZING" as const, autoChatReadStatus: "READY", manualPasteRequired: false, autoSend: false };
    claimedNotificationId = notification.id;
    const notifyId = decryptWecomCredential(notification.notifyIdCiphertext);
    const prepared = parsePreparedMessages(await callDataZoneProgram(binding.corpId, DATAZONE_ABILITIES.prepare, {
      action: "prepare_current_conversation", member_userid: binding.wecomUserId, external_userid: input.externalUserId
    }, notifyId));
    if (!prepared.length) {
      await prisma.wecomDataZoneNotification.update({ where: { id: notification.id }, data: { status: "ignored", consumedAt: new Date(), errorCode: "NO_EXACT_CURRENT_CUSTOMER_MESSAGE" } });
      return latest?.status === "ready" ? publicAnalysis(latest.id, latest.messageId, parseStored(latest.analysisJson), true) : { status: "WAITING_FOR_CUSTOMER_MESSAGE" as const, autoChatReadStatus: "READY", manualPasteRequired: false, autoSend: false };
    }
    const newest = prepared[prepared.length - 1];
    if (latest?.messageId === newest.msgid && latest.status === "ready") {
      await prisma.wecomDataZoneNotification.update({ where: { id: notification.id }, data: { status: "consumed", consumedAt: new Date() } });
      return publicAnalysis(latest.id, latest.messageId, parseStored(latest.analysisJson), true);
    }
    const result = await prisma.wecomSmartReplyResult.upsert({
      where: { enterpriseId_customerId_messageId: { enterpriseId: actor.enterpriseId, customerId: customer.id, messageId: newest.msgid } },
      update: {},
      create: { enterpriseId: actor.enterpriseId, customerId: customer.id, messageId: newest.msgid, messageSentAt: newest.send_time ? new Date(newest.send_time * 1000) : null, status: "pending", analysisJson: "{}" }
    });
    const fragments = await businessFragments(actor.enterpriseId, customer.id);
    const response = await startAnalysis(binding.corpId, result.id, newest.msgid, prepared, fragments);
    await prisma.wecomDataZoneNotification.update({ where: { id: notification.id }, data: { status: "consumed", consumedAt: new Date() } });
    claimedNotificationId = "";
    return response;
  } catch (error) {
    if (error instanceof SalesFlowError) throw error;
    const code = safeDataZoneError(error);
    if (claimedNotificationId) {
      await prisma.wecomDataZoneNotification.updateMany({
        where: { id: claimedNotificationId, status: "processing" },
        data: { status: "failed", consumedAt: new Date(), errorCode: code }
      }).catch(() => undefined);
    }
    throw new SalesFlowError(code, code === "BLOCKED_DATAZONE_PERMISSION" ? 403 : 503, code === "BLOCKED_DATAZONE_PERMISSION" ? "DataZone 权限尚未开通" : "当前客户消息分析暂时不可用");
  }
}
