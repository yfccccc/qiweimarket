import { salesRequest } from "@/lib/sales/request";
import { NextResponse } from "next/server";
import { requireApplicationIdentity } from "@/lib/auth-mode";
import { analyzeCustomer, arsenalResourceUrl } from "@/lib/battle-store";
import { isCustomerSendableScript } from "@/lib/internal-metadata-guard";
import { followupHistory, salesCustomer } from "@/lib/sales/followup-store";
import { confirmedText } from "@/lib/sales/conversation";
import { salesError, SalesFlowError } from "@/lib/sales/api-error";
import { availableArsenalWhere } from "@/lib/integration/arsenal-access";
import { prisma } from "@/lib/prisma";
import { runWithAiUsageContext } from "@/lib/ai/usage-ledger";
import { parseArsenalSolutionContent } from "@/lib/arsenal-solution";
import { SMART_REPLY_CAPABILITY, applySmartReplyStageContext, smartReplyCustomerContext, smartReplyIntentLabel, smartReplyJudgment } from "@/lib/smart-reply";
import { randomUUID } from "node:crypto";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  try {
    const actor = await requireApplicationIdentity();
    const body = await salesRequest(request);
    if ((body?.customerId != null && (typeof body.customerId !== "string" || !body.customerId.trim())) || typeof body?.communication !== "string" || !body.communication.trim() || body.communication.length > 4000) throw new SalesFlowError("INVALID_INPUT", 400, "请输入最多4000字的沟通内容");
    const requestedSessionId = typeof body?.analysisSessionId === "string" ? body.analysisSessionId.trim() : "";
    if (requestedSessionId && !/^[a-zA-Z0-9-]{8,80}$/.test(requestedSessionId)) throw new SalesFlowError("INVALID_INPUT", 400, "分析会话标识无效");
    const analysisSessionId = requestedSessionId || randomUUID();
    const customer = body.customerId == null ? null : await salesCustomer(actor, body.customerId, true);
    const history = customer ? await followupHistory(actor, customer.id, "actual-contact") : { confirmed: [], previousRecords: [] };
    let knowledgeUnavailable = false;
    const confirmedHistory = [
      customer?.lastCommunication ? `客户最近沟通记录（含计划时不代表已执行）：${customer.lastCommunication}` : "",
      ...history.confirmed.slice(0, 3).map(item => `人工确认跟进：${confirmedText(item.fields)}`),
      ...history.previousRecords.slice(0, 3).map(item => [
        `记录时间：${item.createdAt.toISOString()}`,
        item.originalCommunication ? `当时沟通：${item.originalCommunication}` : "",
        item.actionTaken ? `记录的实际动作：${item.actionTaken}` : "",
        item.nextAction ? `当时下一步计划（不代表已执行）：${item.nextAction}` : ""
      ].filter(Boolean).join("；"))
    ].filter(Boolean).join("\n").slice(0, 12000);
    let generated;
    try {
      generated = await runWithAiUsageContext({
        enterpriseId: actor.enterpriseId, memberId: actor.userId, memberName: actor.userName, memberRole: actor.role,
        feature: "smart_reply", operationSource: "enterprise", actualOperator: actor.userId
      }, async () => {
        const input = { enterpriseId: actor.enterpriseId, customerId: customer?.id ?? null, businessPackId: customer?.businessPackId,
          communication: body.communication, confirmedHistory, onKnowledgeUnavailable: () => { knowledgeUnavailable = true; } };
        return {
          analysis: await analyzeCustomer(input),
          generationMode: "STANDARD" as const,
          fallbackReason: null
        };
      });
    } catch (error) {
      if (error instanceof Error && error.cause === "FAST_RESPONSE_GUARD_UNSUPPORTED_ABSENCE") {
        throw new SalesFlowError("AI_UNAVAILABLE", 503, "AI回复将尚未确认的信息表述为企业没有相关资料或资质，本次未生成可发送回复。请保留待核实状态，不据此判断企业实际情况。");
      }
      if (error instanceof Error && (error.cause === "FAST_RESPONSE_GUARD_UNCONFIRMED_COMPLETED_ACTION"
        || error.cause === "FAST_RESPONSE_GUARD_UNCONFIRMED_ACTION_STATE")) {
        throw new SalesFlowError("AI_UNAVAILABLE", 503, "AI回复包含未经证实的已完成或正在执行的服务动作，本次未生成可发送回复。请先核实实际执行情况，客户档案和跟进记录仍可使用。");
      }
      throw new SalesFlowError("AI_UNAVAILABLE", 503, "AI建议暂时无法生成，客户档案和跟进记录仍可使用");
    }
    const generationMode = generated.generationMode;
    const analysis = applySmartReplyStageContext(generated.analysis, customer?.currentStage?.value || "");
    const materials = await prisma.arsenalItem.findMany({ where: { id: { in: analysis.recommendedArsenalIds },
      enterpriseId: actor.enterpriseId, businessPackId: customer?.businessPackId ?? analysis.grounding?.businessPackId, ...availableArsenalWhere() },
      select: { id: true, title: true, category: true, description: true, script: true, sourceAssetId: true, contentJson: true,
        relatedStage: { select: { value: true, label: true, enabled: true } } } });
    return NextResponse.json({ analysisSessionId, analysis, materials: materials.map(({ contentJson, script, relatedStage, ...item }) => ({ ...item, analysisSessionId,
      ...parseArsenalSolutionContent(contentJson), applicableStage: relatedStage?.enabled ? relatedStage.label : "", applicableStageCode: relatedStage?.enabled ? relatedStage.value : "",
      // Imported assets retain their existing live authorization + human-copy workflow.
      script: !item.sourceAssetId && isCustomerSendableScript(script) ? script : "", url: item.sourceAssetId ? "" : arsenalResourceUrl(contentJson)
    })), smartReply: {
      ...SMART_REPLY_CAPABILITY,
      analysisSessionId,
      sessionBindings: {
        primaryQuestion: analysisSessionId,
        shortReply: analysisSessionId,
        standardReply: analysisSessionId,
        detailedReply: analysisSessionId,
        customerJudgment: analysisSessionId,
        intent: analysisSessionId,
        mainIssue: analysisSessionId,
        nextAction: analysisSessionId,
        citations: analysisSessionId,
        recommendedAssets: analysisSessionId,
        advisor: analysisSessionId
      },
      generationMode,
      fallbackReason: generated.fallbackReason,
      primaryQuestion: body.communication.trim(),
      customerReply: analysis.replies,
      customerJudgment: {
        intent: smartReplyIntentLabel(analysis),
        stage: customer?.stageLabel || "身份待确认",
        mainIssue: analysis.realNeed,
        opportunity: analysis.possibility,
        risk: analysis.risks[0] ?? ""
      },
      nextAction: { action: analysis.recommendedAction, reason: analysis.strategy, suggestedTime: "" },
      internalSummary: analysis.summary,
      citations: analysis.knowledgeCitations ?? [],
      intentLabel: smartReplyIntentLabel(analysis),
      judgment: smartReplyJudgment(analysis),
      customerContext: customer ? smartReplyCustomerContext(customer) : null,
      knowledgeSourceCount: analysis.knowledgeCitations?.length ?? 0,
      weaponCount: materials.length
    }, warning: knowledgeUnavailable ? "KNOWLEDGE_UNAVAILABLE" : null }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return salesError(error); }
}
