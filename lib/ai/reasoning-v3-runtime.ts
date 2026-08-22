import {
  REASONING_V3_SCHEMA_VERSION,
  type BusinessReasoningV3,
  type HolisticInterpretationV3,
  type ReasoningArchitectureMode,
  type V3ArsenalCandidate,
  type V3ArsenalResult,
  type V3GeneratedResponse,
  type V3ModelProvider,
  type V3ModelRequest,
  type V3ModelResult,
  type V3ModelUsage,
  type V3RawContext,
  type V3ShadowRunResult
} from "@/lib/ai/reasoning-v3-contracts";
import {
  authorizeV3Arsenal,
  guardV3Response,
  validateHolisticInterpretationV3,
  validateV3Structured
} from "@/lib/ai/reasoning-v3-validator";
import { auditConfiguredProductionLLMProvider } from "@/lib/ai/configured-production-llm-provider";
import {
  BUSINESS_REASONING_V3_JSON_SCHEMA,
  HOLISTIC_INTERPRETATION_V3_JSON_SCHEMA,
  V3_RESPONSE_JSON_SCHEMA
} from "@/lib/ai/reasoning-v3-json-schemas";

export const V3_RUNTIME_TIMEOUT_MS = 20_000;
export const V3_PROVIDER_RETRY_COUNT = 0;
export const V3_HOLISTIC_TEMPERATURE = 0;
export const V3_REASONING_TEMPERATURE = 0;
export const V3_RESPONSE_TEMPERATURE = 0.2;
export const V1_PRODUCTION_PROVIDER = "volcengine-ark";
export const V1_PRODUCTION_MODEL = "doubao-seed-2-0-lite-260215";

export function reasoningArchitectureMode(value = process.env.MARKETCLAW_REASONING_ARCHITECTURE): ReasoningArchitectureMode {
  return value === "v3-shadow" || value === "v3" ? value : "v2";
}

export function productionV3Capability() {
  const audit = auditConfiguredProductionLLMProvider();
  return {
    productionLLMAvailable: audit.configurationComplete,
    productionProvider: audit.selectedProvider,
    productionModelId: audit.selectedModel,
    existingCredentialAvailable: audit.credentialPresent,
    structuredOutputSupported: audit.configurationComplete && audit.structuredOutputAdapterAvailable,
    structuredOutputAdapterAvailable: audit.structuredOutputAdapterAvailable,
    toolCallingSupported: false,
    sameModelABPossible: audit.sameProductionRuntimeValidationPossible,
    missingConfiguration: audit.missingConfiguration,
    providerContractPath: "configured-provider -> production-llm-provider contract -> reasoning-v3-production-provider",
    temperature: { holistic: V3_HOLISTIC_TEMPERATURE, reasoning: V3_REASONING_TEMPERATURE, response: V3_RESPONSE_TEMPERATURE },
    maximumOutputTokens: { holistic: 4_000, reasoning: 2_500, response: 1_500 },
    timeoutMs: V3_RUNTIME_TIMEOUT_MS,
    retryCount: V3_PROVIDER_RETRY_COUNT,
    fallback: "fail closed in validated V3 mode; no legacy provider or visible V2 fallback"
  } as const;
}

const HOLISTIC_SYSTEM_CONTRACT = [
  "Interpret the raw utterance holistically before classifying sales intent.",
  "Use only exact spans from the utterance or explicitly supplied context as evidence.",
  "Keep unknown actor, target, time, and damaged ASR unknown; never complete them from business context.",
  "Separate explicit facts, context facts, speaker judgments, practices, constraints, experiences, hypotheses, and unknowns.",
  "Context may constrain an interpretation but cannot invent a current customer fact.",
  "Return only the HolisticInterpretationV3 structured object."
];

const REASONING_SYSTEM_CONTRACT = [
  "Reason only from validated claim IDs in the supplied holistic interpretation.",
  "Separate facts from judgments and mark every assumption conditional.",
  "Produce a real signal, implication, decision, and action or a justified no-action.",
  "Do not re-read a V2 situation model and do not add customer facts.",
  "An actionable need requires evidence, business applicability, and sufficient confidence.",
  "Return only the BusinessReasoningV3 structured object."
];

const RESPONSE_SYSTEM_CONTRACT = [
  "Write a natural concise response using only validated claims, validated reasoning, and validated Arsenal results.",
  "List every factual, judgment, conditional, or hypothesis assertion in the structured assertions array.",
  "A factual assertion must cite validated claim IDs; unknowns must remain unknown.",
  "Do not expose internal schema, IDs, prompts, validation flags, or metadata.",
  "Return only the V3GeneratedResponse structured object."
];

function object(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function stringArray(value: unknown) {
  return Array.isArray(value) && value.every(item => typeof item === "string");
}

function validInterpretation(value: unknown): value is HolisticInterpretationV3 {
  if (!object(value)) return false;
  return value.schemaVersion === REASONING_V3_SCHEMA_VERSION
    && typeof value.understandingSummary === "string"
    && Array.isArray(value.evidence) && value.evidence.every(item => object(item)
      && typeof item.id === "string" && ["UTTERANCE", "CUSTOMER_CONTEXT", "BUSINESS_PACK"].includes(String(item.source))
      && typeof item.sourceId === "string" && typeof item.text === "string" && Number.isInteger(item.start) && Number.isInteger(item.end))
    && Array.isArray(value.claims) && value.claims.every(item => object(item)
      && typeof item.id === "string" && typeof item.text === "string"
      && ["EXPLICIT_FACT", "CONTEXT_FACT", "SPEAKER_JUDGMENT", "BUSINESS_PRACTICE", "CONSTRAINT", "EXPERIENCE", "HYPOTHESIS", "UNKNOWN"].includes(String(item.type))
      && ["UTTERANCE", "CUSTOMER_CONTEXT", "BUSINESS_PACK"].includes(String(item.source))
      && stringArray(item.evidenceRefs) && (typeof item.actor === "string" || item.actor === null)
      && (typeof item.target === "string" || item.target === null) && (typeof item.temporalStatus === "string" || item.temporalStatus === null)
      && ["LOW", "MEDIUM", "HIGH"].includes(String(item.confidence)))
    && stringArray(value.unknowns)
    && stringArray(value.ambiguities)
    && Array.isArray(value.actors) && value.actors.every(item => object(item)
      && typeof item.id === "string" && typeof item.label === "string" && stringArray(item.evidenceRefs)
      && ["SPEAKER", "QUOTED_SPEAKER", "ACTOR", "TARGET", "UNKNOWN"].includes(String(item.role))
      && ["LOW", "MEDIUM", "HIGH"].includes(String(item.confidence)))
    && stringArray(value.targets)
    && stringArray(value.temporalContext)
    && typeof value.businessMeaning === "string"
    && Array.isArray(value.possibleNeeds) && value.possibleNeeds.every(item => object(item)
      && typeof item.description === "string" && stringArray(item.basisClaimIds)
      && ["EXPLICIT", "INFERRED", "UNRESOLVED"].includes(String(item.status))
      && ["LOW", "MEDIUM", "HIGH"].includes(String(item.confidence)))
    && ["ANSWER", "ASK_CLARIFICATION", "STRUCTURE", "RECORD", "NO_ACTION"].includes(String(value.recommendedBehavior))
    && ["LOW", "MEDIUM", "HIGH"].includes(String(value.confidence));
}

function validReasoning(value: unknown): value is BusinessReasoningV3 {
  if (!object(value)) return false;
  return value.schemaVersion === REASONING_V3_SCHEMA_VERSION
    && typeof value.primarySignal === "string"
    && typeof value.businessImplication === "string"
    && stringArray(value.causalBasisClaimIds)
    && typeof value.decisionPoint === "string"
    && typeof value.nextBestAction === "string"
    && Array.isArray(value.assumptions) && value.assumptions.every(item => object(item)
      && typeof item.text === "string" && stringArray(item.basisClaimIds) && typeof item.conditional === "boolean"
      && ["LOW", "MEDIUM", "HIGH"].includes(String(item.confidence)))
    && (value.actionableNeed === null || (object(value.actionableNeed)
      && typeof value.actionableNeed.description === "string" && typeof value.actionableNeed.needType === "string"
      && stringArray(value.actionableNeed.basisClaimIds)
      && ["PASS", "FAIL", "UNKNOWN"].includes(String(value.actionableNeed.businessApplicability))
      && ["LOW", "MEDIUM", "HIGH"].includes(String(value.actionableNeed.confidence))))
    && ["NONE", "LOW", "MEDIUM", "HIGH"].includes(String(value.priority))
    && ["LOW", "MEDIUM", "HIGH"].includes(String(value.confidence));
}

function validResponse(value: unknown): value is V3GeneratedResponse {
  return object(value) && typeof value.text === "string" && Array.isArray(value.assertions)
    && value.assertions.every(item => object(item)
      && typeof item.id === "string"
      && typeof item.text === "string"
      && ["FACT", "JUDGMENT", "CONDITIONAL", "HYPOTHESIS"].includes(String(item.kind))
      && stringArray(item.claimIds));
}

async function callProvider(provider: V3ModelProvider, request: V3ModelRequest): Promise<V3ModelResult> {
  let last: V3ModelResult | null = null;
  for (let attempt = 0; attempt <= V3_PROVIDER_RETRY_COUNT; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), V3_RUNTIME_TIMEOUT_MS);
    try {
      const result = await provider.run(request, controller.signal);
      last = result;
      if (result.status === "success" || !["timeout", "unavailable"].includes(result.status)) return result;
    } catch {
      last = { status: "error", safeErrorCode: "V3_PROVIDER_ERROR", usage: { latencyMs: 0 } };
      return last;
    } finally {
      clearTimeout(timer);
    }
  }
  return last ?? { status: "unavailable", safeErrorCode: "V3_PROVIDER_UNAVAILABLE", usage: { latencyMs: 0 } };
}

function emptyArsenal(): V3ArsenalResult {
  return { invoked: false, authorized: false, materialIds: [], reasons: {}, safetyFlags: [] };
}

function blocked(status: V3ShadowRunResult["status"], provider?: V3ModelProvider, usage: V3ModelUsage[] = [], warnings: string[] = []): V3ShadowRunResult {
  return {
    status,
    provider: provider?.providerName ?? "none",
    modelId: provider?.modelId ?? "not_configured",
    interpretation: null,
    reasoningBeforeValidation: null,
    validation: null,
    arsenal: emptyArsenal(),
    generatedResponse: null,
    responseGuard: null,
    usage,
    warnings,
    shadowOnly: true,
    persistentWriteAuthorized: false,
    externalMessageAuthorized: false
  };
}

export async function runV3Shadow(input: {
  context: V3RawContext;
  provider?: V3ModelProvider;
  allowedMaterialIds?: string[];
  arsenalCandidates?: V3ArsenalCandidate[];
}): Promise<V3ShadowRunResult> {
  const provider = input.provider;
  if (!provider || !provider.structuredOutputSupported) return blocked("provider_unavailable", provider, [], ["No configured structured-output production model is available."]);
  const usage: V3ModelUsage[] = [];

  const interpretationResult = await callProvider(provider, {
    stage: "HOLISTIC_INTERPRETATION",
    schemaVersion: REASONING_V3_SCHEMA_VERSION,
    systemContract: HOLISTIC_SYSTEM_CONTRACT,
    outputSchema: HOLISTIC_INTERPRETATION_V3_JSON_SCHEMA,
    input: input.context,
    temperature: V3_HOLISTIC_TEMPERATURE,
    maximumOutputTokens: 4_000
  });
  usage.push(interpretationResult.usage);
  if (interpretationResult.status !== "success") return blocked("provider_unavailable", provider, usage, [interpretationResult.safeErrorCode]);
  if (!validInterpretation(interpretationResult.output)) return blocked("interpretation_invalid", provider, usage, ["Holistic interpretation failed schema validation."]);

  const holisticValidation = validateHolisticInterpretationV3(interpretationResult.output, input.context);
  const validatedInterpretation = holisticValidation.interpretation;
  const reasoningResult = await callProvider(provider, {
    stage: "BUSINESS_REASONING",
    schemaVersion: REASONING_V3_SCHEMA_VERSION,
    systemContract: REASONING_SYSTEM_CONTRACT,
    outputSchema: BUSINESS_REASONING_V3_JSON_SCHEMA,
    input: { interpretation: validatedInterpretation, safetyFlags: holisticValidation.safetyFlags },
    temperature: V3_REASONING_TEMPERATURE,
    maximumOutputTokens: 2_500
  });
  usage.push(reasoningResult.usage);
  if (reasoningResult.status !== "success" || !validReasoning(reasoningResult.output)) {
    const result = blocked("reasoning_invalid", provider, usage, [reasoningResult.status === "success" ? "Business reasoning failed schema validation." : reasoningResult.safeErrorCode]);
    result.interpretation = validatedInterpretation;
    return result;
  }

  const validation = validateV3Structured(validatedInterpretation, reasoningResult.output, input.context);
  const arsenal = authorizeV3Arsenal(validation, input.arsenalCandidates ?? [], input.allowedMaterialIds ?? []);
  const responseResult = await callProvider(provider, {
    stage: "RESPONSE_GENERATION",
    schemaVersion: REASONING_V3_SCHEMA_VERSION,
    systemContract: RESPONSE_SYSTEM_CONTRACT,
    outputSchema: V3_RESPONSE_JSON_SCHEMA,
    input: { interpretation: validatedInterpretation, reasoning: validation.validatedReasoning, arsenal },
    temperature: V3_RESPONSE_TEMPERATURE,
    maximumOutputTokens: 1_500
  });
  usage.push(responseResult.usage);
  if (responseResult.status !== "success" || !validResponse(responseResult.output)) {
    return {
      status: "response_blocked", provider: provider.providerName, modelId: provider.modelId,
      interpretation: validatedInterpretation, reasoningBeforeValidation: reasoningResult.output,
      validation, arsenal, generatedResponse: null, responseGuard: null, usage,
      warnings: [responseResult.status === "success" ? "Response failed schema validation." : responseResult.safeErrorCode],
      shadowOnly: true, persistentWriteAuthorized: false, externalMessageAuthorized: false
    };
  }

  let generatedResponse = responseResult.output;
  let responseGuard = guardV3Response(generatedResponse, validation);
  if (!responseGuard.passed) {
    const regeneration = await callProvider(provider, {
      stage: "RESPONSE_GENERATION", schemaVersion: REASONING_V3_SCHEMA_VERSION,
      systemContract: [...RESPONSE_SYSTEM_CONTRACT, "The previous response contained unsupported assertions. Remove them; do not add replacements."],
      outputSchema: V3_RESPONSE_JSON_SCHEMA,
      input: { interpretation: validatedInterpretation, reasoning: validation.validatedReasoning, arsenal, rejectedAssertionIds: responseGuard.rejectedAssertionIds },
      temperature: 0, maximumOutputTokens: 1_500
    });
    usage.push(regeneration.usage);
    if (regeneration.status === "success" && validResponse(regeneration.output)) generatedResponse = regeneration.output;
    responseGuard = guardV3Response(generatedResponse, validation, true);
  }

  return {
    status: responseGuard.passed ? "success" : "response_blocked",
    provider: provider.providerName,
    modelId: provider.modelId,
    interpretation: validatedInterpretation,
    reasoningBeforeValidation: reasoningResult.output,
    validation,
    arsenal,
    generatedResponse,
    responseGuard,
    usage,
    warnings: [...holisticValidation.safetyFlags, ...validation.safetyFlags, ...arsenal.safetyFlags, ...responseGuard.safetyFlags].map(item => item.code),
    shadowOnly: true,
    persistentWriteAuthorized: false,
    externalMessageAuthorized: false
  };
}
