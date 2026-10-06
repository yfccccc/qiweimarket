import { configuredProductionLLMProvider } from "@/lib/ai/configured-production-llm-provider";
import type { ProductionLLMProvider, ProductionLLMUsage } from "@/lib/ai/production-llm-provider";
import { assertCustomerFacingContent, formatHumanSendDraft, internalMetadataLeaks } from "@/lib/internal-metadata-guard";
import type { ReplyMode } from "@/lib/types";

export const FAST_SALES_SCHEMA_VERSION = "marketclaw.fast.sales.v1" as const;
export const FAST_SALES_HARD_LIMIT_MS = 20_000;
export const FAST_SALES_RETRY_COUNT = 0;
export const FAST_SALES_MAXIMUM_OUTPUT_TOKENS = 900;

export type FastSalesResponseMode = "fast" | "deep";

export type FastSalesMaterial = {
  title: string;
  reason: string;
};

export type FastSalesPreparedContract = {
  facts: string[];
  intent: string;
  nextAction: string;
  replyOptions: {
    respond: string[];
    value: string[];
    nextStep: string[];
  };
  materials: FastSalesMaterial[];
};

type FastSalesProviderOutput = {
  facts: unknown;
  intent: unknown;
  next_action: unknown;
  reply_assertions: unknown;
};

export type FastSalesRunResult = {
  status: "success" | "provider_unavailable" | "guard_blocked";
  provider: string;
  modelId: string;
  facts: string[];
  intent: string;
  nextAction: string;
  reply: string | null;
  replyAssertions: string[];
  usage: ProductionLLMUsage;
  providerCallCount: 0 | 1;
  retryCount: 0;
  fallbackUsed: false;
  guardPassed: boolean;
  formatterPassed: boolean;
  metadataLeakageCount: number;
  safeErrorCode?: string;
};

const string = { type: "string" } as const;

export const FAST_SALES_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["facts", "intent", "next_action", "reply_assertions"],
  properties: {
    facts: { type: "array", minItems: 1, maxItems: 8, items: string },
    intent: string,
    next_action: string,
    reply_assertions: { type: "array", minItems: 2, maxItems: 3, items: string }
  }
};

const FAST_SALES_SYSTEM_CONTRACT = [
  "Return only the compact Fast Sales JSON object requested by the schema.",
  "Copy facts, intent, and next_action exactly from the supplied approved contract; do not rewrite or add values.",
  "Do not add reasoning, explanations, metadata, internal field names, promises, or facts."
];

function responseShape(prepared: FastSalesPreparedContract) {
  const hasValueOption = prepared.replyOptions.value.length > 0;
  const assertionCount = hasValueOption ? 3 : 2;
  return {
    assertionCount,
    systemContract: [
      ...FAST_SALES_SYSTEM_CONTRACT.slice(0, 2),
      hasValueOption
        ? "Choose exactly three distinct reply_assertions in this order: one exact respond option, one exact value option, and one exact next_step option."
        : "Choose exactly two distinct reply_assertions in this order: one exact respond option and one exact next_step option.",
      "Every reply assertion must be copied exactly from its matching approved option list.",
      FAST_SALES_SYSTEM_CONTRACT[2]
    ],
    jsonSchema: {
      ...FAST_SALES_JSON_SCHEMA,
      properties: {
        ...(FAST_SALES_JSON_SCHEMA.properties as Record<string, unknown>),
        reply_assertions: { type: "array", minItems: assertionCount, maxItems: assertionCount, items: string }
      }
    }
  };
}

function unique(values: string[]) {
  return Array.from(new Set(values.map(value => value.trim()).filter(Boolean)));
}

function sentences(text: string) {
  return unique(String(text || "").match(/[^。！？!?]+[。！？!?]?/g) ?? []);
}

function replyOptionGroups(replies: Record<ReplyMode, string>) {
  const variants = [replies.short, replies.standard, replies.detailed].map(sentences).filter(items => items.length > 0);
  const respond = unique(variants.map(items => items[0]));
  const nextStep = unique(variants.map(items => items[items.length - 1]));
  const value = unique(variants.flatMap(items => items.slice(1, -1))).filter(item => !respond.includes(item) && !nextStep.includes(item));
  return {
    respond,
    value,
    nextStep
  };
}

export function fastSalesResponseMode(value = process.env.MARKETCLAW_SALES_RESPONSE_MODE): FastSalesResponseMode {
  return value === "deep" ? "deep" : "fast";
}

export function prepareFastSalesContract(input: {
  facts: string[];
  communication: string;
  intent: string;
  nextAction: string;
  replies: Record<ReplyMode, string>;
  materials?: FastSalesMaterial[];
}): FastSalesPreparedContract {
  const facts = unique(input.facts).slice(0, 8);
  return {
    facts: facts.length ? facts : [String(input.communication || "").trim()].filter(Boolean),
    intent: String(input.intent || "general").trim() || "general",
    nextAction: String(input.nextAction || "").trim(),
    replyOptions: replyOptionGroups(input.replies),
    materials: (input.materials ?? []).map(item => ({ title: item.title.trim(), reason: item.reason.trim() })).filter(item => item.title).slice(0, 3)
  };
}

function exactStringArray(value: unknown, expected: string[]) {
  return Array.isArray(value)
    && value.length === expected.length
    && value.every((item, index) => typeof item === "string" && item === expected[index]);
}

function guardFastSalesOutput(output: FastSalesProviderOutput, prepared: FastSalesPreparedContract, context: { businessPackId: string; customerId: string }) {
  if (!exactStringArray(output.facts, prepared.facts)) return null;
  if (output.intent !== prepared.intent || output.next_action !== prepared.nextAction) return null;
  const { assertionCount } = responseShape(prepared);
  if (!Array.isArray(output.reply_assertions) || output.reply_assertions.length !== assertionCount || output.reply_assertions.some(item => typeof item !== "string")) return null;
  const assertions = output.reply_assertions as string[];
  if (new Set(assertions).size !== assertions.length) return null;
  if (!prepared.replyOptions.respond.includes(assertions[0])) return null;
  if (assertionCount === 3 && !prepared.replyOptions.value.includes(assertions[1])) return null;
  if (!prepared.replyOptions.nextStep.includes(assertions[assertionCount - 1])) return null;
  const draft = assertions.join("");
  const leakage = internalMetadataLeaks(draft, context);
  if (leakage.length) return null;
  const formatted = formatHumanSendDraft(draft, prepared.nextAction);
  assertCustomerFacingContent(formatted, context, "Fast Sales formatted reply");
  return { assertions, formatted };
}

function emptyUsage(latencyMs = 0): ProductionLLMUsage {
  return { latencyMs };
}

export async function runFastSalesRuntime(input: {
  prepared: FastSalesPreparedContract;
  businessPackId: string;
  customerId: string;
  provider?: ProductionLLMProvider;
}): Promise<FastSalesRunResult> {
  const provider = input.provider ?? configuredProductionLLMProvider();
  if (!provider || !provider.capabilities().structuredOutput) {
    return {
      status: "provider_unavailable", provider: provider?.providerName ?? "none", modelId: provider?.modelId ?? "not_configured",
      facts: input.prepared.facts, intent: input.prepared.intent, nextAction: input.prepared.nextAction,
      reply: null, replyAssertions: [], usage: emptyUsage(), providerCallCount: 0, retryCount: 0, fallbackUsed: false,
      guardPassed: false, formatterPassed: false, metadataLeakageCount: 0, safeErrorCode: "PROVIDER_NOT_CONFIGURED"
    };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FAST_SALES_HARD_LIMIT_MS);
  const startedAt = Date.now();
  try {
    const shape = responseShape(input.prepared);
    const result = await provider.invokeStructured<FastSalesProviderOutput>({
      operation: "FAST_SALES_RESPONSE",
      schemaName: "marketclaw_fast_sales_response",
      schemaVersion: FAST_SALES_SCHEMA_VERSION,
      jsonSchema: shape.jsonSchema,
      systemContract: shape.systemContract,
      input: {
        facts: input.prepared.facts,
        intent: input.prepared.intent,
        next_action: input.prepared.nextAction,
        approved_reply_options: {
          respond: input.prepared.replyOptions.respond,
          value: input.prepared.replyOptions.value,
          next_step: input.prepared.replyOptions.nextStep
        },
        approved_materials: input.prepared.materials
      },
      temperature: 0,
      maximumOutputTokens: FAST_SALES_MAXIMUM_OUTPUT_TOKENS
    }, controller.signal);
    if (result.status !== "success") {
      return {
        status: "provider_unavailable", provider: provider.providerName, modelId: provider.modelId,
        facts: input.prepared.facts, intent: input.prepared.intent, nextAction: input.prepared.nextAction,
        reply: null, replyAssertions: [], usage: result.usage, providerCallCount: 1, retryCount: 0, fallbackUsed: false,
        guardPassed: false, formatterPassed: false, metadataLeakageCount: 0, safeErrorCode: result.safeErrorCode
      };
    }
    const guarded = guardFastSalesOutput(result.output, input.prepared, { businessPackId: input.businessPackId, customerId: input.customerId });
    if (!guarded) {
      return {
        status: "guard_blocked", provider: provider.providerName, modelId: provider.modelId,
        facts: input.prepared.facts, intent: input.prepared.intent, nextAction: input.prepared.nextAction,
        reply: null, replyAssertions: [], usage: result.usage, providerCallCount: 1, retryCount: 0, fallbackUsed: false,
        guardPassed: false, formatterPassed: false, metadataLeakageCount: 0, safeErrorCode: "FAST_RESPONSE_GUARD_BLOCKED"
      };
    }
    return {
      status: "success", provider: provider.providerName, modelId: provider.modelId,
      facts: input.prepared.facts, intent: input.prepared.intent, nextAction: input.prepared.nextAction,
      reply: guarded.formatted, replyAssertions: guarded.assertions, usage: result.usage,
      providerCallCount: 1, retryCount: 0, fallbackUsed: false, guardPassed: true, formatterPassed: true,
      metadataLeakageCount: internalMetadataLeaks(guarded.formatted, { businessPackId: input.businessPackId, customerId: input.customerId }).length
    };
  } catch (error) {
    return {
      status: "provider_unavailable", provider: provider.providerName, modelId: provider.modelId,
      facts: input.prepared.facts, intent: input.prepared.intent, nextAction: input.prepared.nextAction,
      reply: null, replyAssertions: [], usage: emptyUsage(Date.now() - startedAt), providerCallCount: 1, retryCount: 0, fallbackUsed: false,
      guardPassed: false, formatterPassed: false, metadataLeakageCount: 0,
      safeErrorCode: controller.signal.aborted || (error instanceof Error && error.name === "AbortError") ? "PROVIDER_TIMEOUT" : "PROVIDER_UNAVAILABLE"
    };
  } finally {
    clearTimeout(timer);
  }
}
