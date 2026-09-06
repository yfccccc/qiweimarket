import type { AdvisorAnalysis, Customer } from "@/lib/types";
import type { V3ModelProvider, V3ShadowRunResult } from "@/lib/ai/reasoning-v3-contracts";
import { reasoningArchitectureMode, runV3Shadow } from "@/lib/ai/reasoning-v3-runtime";
import { configuredProductionLLMProvider } from "@/lib/ai/configured-production-llm-provider";
import { ProductionV3ModelProvider } from "@/lib/ai/reasoning-v3-production-provider";

export const V3_SAFE_UNAVAILABLE_MESSAGE = "客户判断暂时无法完成，请稍后再试；当前客户资料和跟进记录没有被修改。";

export function configuredProductionV3Provider(): V3ModelProvider | undefined {
  const provider = configuredProductionLLMProvider();
  return provider ? new ProductionV3ModelProvider(provider) : undefined;
}

function customerContext(customer: Customer) {
  return [
    ["customer-stage", customer.stage],
    ["customer-core-need", customer.coreNeed],
    ["customer-obstacle", customer.obstacle],
    ["customer-stakeholder-read", customer.stakeholderRead],
    ["customer-last-communication", customer.lastCommunication],
    ["customer-risk", customer.risk],
    ["customer-opportunity", customer.opportunity],
    ["customer-next-action", customer.nextAction]
  ].filter((item): item is [string, string] => Boolean(item[1])).map(([id, text]) => ({ id, text }));
}

export async function runAdvisorV3Shadow(input: {
  communication: string;
  customer: Customer;
  businessPackId: string;
  businessPackName?: string;
  allowedMaterialIds: string[];
  provider?: V3ModelProvider;
}) {
  return runV3Shadow({
    context: {
      utterance: input.communication,
      customerContext: customerContext(input.customer),
      businessPackContext: input.businessPackName ? [{ id: input.businessPackId, text: input.businessPackName }] : []
    },
    provider: input.provider ?? configuredProductionV3Provider(),
    allowedMaterialIds: input.allowedMaterialIds
  });
}

export function v3ShadowToAdvisorAnalysis(shadow: V3ShadowRunResult, grounding?: AdvisorAnalysis["grounding"]): AdvisorAnalysis | null {
  if (shadow.status !== "success" || !shadow.interpretation || !shadow.validation?.validatedReasoning || !shadow.responseGuard?.passed) return null;
  const reasoning = shadow.validation.validatedReasoning;
  const reply = shadow.responseGuard.visibleText;
  const state = shadow.interpretation.understandingSummary || shadow.interpretation.businessMeaning;
  return {
    summary: state,
    customerState: state,
    realNeed: reasoning.actionableNeed?.description || reasoning.noActionReason || "当前没有经验证的可执行 Need",
    relationshipRead: "仅保留本轮经验证的说话人、参与者与目标关系",
    cooperationStage: "待根据经验证的信息判断",
    possibility: shadow.interpretation.businessMeaning,
    risks: reasoning.risk ? [reasoning.risk] : [],
    strategy: reasoning.businessImplication,
    recommendedReply: reply,
    replies: { short: reply, standard: reply, detailed: reply },
    recommendedAction: reasoning.nextBestAction || reasoning.noActionReason,
    recommendedArsenalIds: shadow.arsenal.materialIds,
    recommendedArsenalReasons: shadow.arsenal.reasons,
    grounding
  };
}

export function selectVisibleAdvisorAnalysis(input: {
  v2: AdvisorAnalysis;
  shadow: V3ShadowRunResult | null;
  mode?: string;
  candidateValidated?: boolean;
}) {
  const mode = reasoningArchitectureMode(input.mode);
  if (mode !== "v3" || !input.candidateValidated) return input.v2;
  if (!input.shadow) throw new Error(V3_SAFE_UNAVAILABLE_MESSAGE);
  const v3 = v3ShadowToAdvisorAnalysis(input.shadow, input.v2.grounding);
  if (!v3) throw new Error(V3_SAFE_UNAVAILABLE_MESSAGE);
  return {
    ...input.v2,
    ...v3,
    detectedIntents: input.v2.detectedIntents,
    primaryIntent: input.v2.primaryIntent,
    secondaryIntents: input.v2.secondaryIntents,
    semanticSignals: input.v2.semanticSignals,
    semanticFrame: input.v2.semanticFrame,
    propositions: input.v2.propositions,
    meaningUnits: input.v2.meaningUnits,
    businessImplications: input.v2.businessImplications,
    businessReasoning: input.v2.businessReasoning,
    understanding: input.v2.understanding,
    knowledgeRoute: input.v2.knowledgeRoute,
    missingSourceSubjects: input.v2.missingSourceSubjects,
    customerSandboxSignals: input.v2.customerSandboxSignals,
    approvedSourceGap: input.v2.approvedSourceGap,
    signalEvidence: input.v2.signalEvidence,
    signalConfidenceHint: input.v2.signalConfidenceHint,
    recommendedAction: input.v2.recommendedAction,
    recommendedArsenalIds: input.v2.recommendedArsenalIds,
    recommendedReply: input.v2.recommendedReply,
    replies: input.v2.replies,
    recommendedArsenalReasons: input.v2.recommendedArsenalReasons,
    grounding: input.v2.grounding
  };
}
