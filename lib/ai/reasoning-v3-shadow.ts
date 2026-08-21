import type { AdvisorAnalysis, Customer } from "@/lib/types";
import type { V3ModelProvider, V3ShadowRunResult } from "@/lib/ai/reasoning-v3-contracts";
import { reasoningArchitectureMode, runV3Shadow } from "@/lib/ai/reasoning-v3-runtime";
import { configuredProductionLLMProvider } from "@/lib/ai/configured-production-llm-provider";
import { ProductionV3ModelProvider } from "@/lib/ai/reasoning-v3-production-provider";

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
  if (mode !== "v3" || !input.candidateValidated || !input.shadow) return input.v2;
  return v3ShadowToAdvisorAnalysis(input.shadow, input.v2.grounding) ?? input.v2;
}
