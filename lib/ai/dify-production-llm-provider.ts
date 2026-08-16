import { createHash } from "node:crypto";

import type {
  ProductionLLMCapabilities,
  ProductionLLMConfigurationAudit,
  ProductionLLMErrorCode,
  ProductionLLMHealth,
  ProductionLLMProvider,
  ProductionLLMResult,
  ProductionLLMUsage,
  StructuredInvocation,
  TextInvocation
} from "@/lib/ai/production-llm-provider";

type EnvironmentLike = Record<string, string | undefined>;
type HttpResponseLike = { ok: boolean; status: number; json: () => Promise<unknown> };
export type ProductionLLMHttpTransport = (url: string, init: {
  method: "POST";
  headers: Record<string, string>;
  body: string;
  signal: AbortSignal;
}) => Promise<HttpResponseLike>;

type DifyProductionConfig = {
  baseUrl: string;
  apiKey: string;
  workflowIdentifier: string;
  modelId: string;
  timeoutMs: number;
  transport: ProductionLLMHttpTransport;
};

type DifyEnvelope = {
  data?: {
    status?: unknown;
    outputs?: {
      marketclaw_response?: unknown;
      marketclaw_text?: unknown;
      marketclaw_usage?: unknown;
    };
    elapsed_time?: unknown;
    total_tokens?: unknown;
    total_price?: unknown;
    currency?: unknown;
  };
};

const PROVIDER = "dify";
const DEFAULT_TIMEOUT_MS = 20_000;
const MAXIMUM_REQUEST_BYTES = 250_000;
const MAXIMUM_RESPONSE_BYTES = 200_000;

function value(env: EnvironmentLike, name: string) {
  return env[name]?.trim() ?? "";
}

function approvedBaseUrl(raw: string) {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || (url.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname));
  } catch {
    return false;
  }
}

export function auditProductionLLMConfiguration(env: EnvironmentLike = process.env): ProductionLLMConfigurationAudit {
  const selectedProvider = value(env, "MARKETCLAW_LLM_PROVIDER").toLowerCase();
  const selectedModel = value(env, "MARKETCLAW_LLM_MODEL");
  const baseUrl = value(env, "MARKETCLAW_LLM_BASE_URL");
  const workflow = value(env, "MARKETCLAW_LLM_WORKFLOW_ID");
  const credentialPresent = Boolean(value(env, "MARKETCLAW_LLM_API_KEY"));
  const missingConfiguration: string[] = [];
  if (selectedProvider !== PROVIDER) missingConfiguration.push("MARKETCLAW_LLM_PROVIDER=dify");
  if (!selectedModel) missingConfiguration.push("MARKETCLAW_LLM_MODEL");
  if (!baseUrl || !approvedBaseUrl(baseUrl)) missingConfiguration.push("MARKETCLAW_LLM_BASE_URL");
  if (!workflow) missingConfiguration.push("MARKETCLAW_LLM_WORKFLOW_ID");
  if (!credentialPresent) missingConfiguration.push("MARKETCLAW_LLM_API_KEY");
  const configurationComplete = missingConfiguration.length === 0;
  return {
    selectedProvider: selectedProvider || "dify",
    selectedModel: selectedModel || "not_configured",
    providerConfigured: selectedProvider === PROVIDER,
    modelConfigured: Boolean(selectedModel),
    baseUrlConfigured: Boolean(baseUrl && approvedBaseUrl(baseUrl)),
    workflowConfigured: Boolean(workflow),
    credentialPresent,
    credentialEnvironmentVariable: "MARKETCLAW_LLM_API_KEY",
    configurationComplete,
    structuredOutputAdapterAvailable: true,
    sameProductionRuntimeValidationPossible: configurationComplete,
    missingConfiguration
  };
}

function defaultTransport(url: string, init: Parameters<ProductionLLMHttpTransport>[1]) {
  return fetch(url, { ...init, redirect: "error", cache: "no-store" });
}

export function configuredProductionLLMProvider(
  env: EnvironmentLike = process.env,
  transport: ProductionLLMHttpTransport = defaultTransport
): DifyProductionLLMProvider | undefined {
  const audit = auditProductionLLMConfiguration(env);
  if (!audit.configurationComplete) return undefined;
  return new DifyProductionLLMProvider({
    baseUrl: value(env, "MARKETCLAW_LLM_BASE_URL").replace(/\/$/, ""),
    apiKey: value(env, "MARKETCLAW_LLM_API_KEY"),
    workflowIdentifier: value(env, "MARKETCLAW_LLM_WORKFLOW_ID"),
    modelId: value(env, "MARKETCLAW_LLM_MODEL"),
    timeoutMs: Number(value(env, "MARKETCLAW_LLM_TIMEOUT_MS")) || DEFAULT_TIMEOUT_MS,
    transport
  });
}

function usage(envelope: DifyEnvelope | undefined, startedAt: number): ProductionLLMUsage {
  const data = envelope?.data;
  const providerUsage = data?.outputs?.marketclaw_usage;
  const record = providerUsage && typeof providerUsage === "object" && !Array.isArray(providerUsage) ? providerUsage as Record<string, unknown> : {};
  const numeric = (x: unknown) => typeof x === "number" && Number.isFinite(x) ? x : undefined;
  const totalTokens = numeric(data?.total_tokens) ?? numeric(record.totalTokens);
  return {
    latencyMs: Date.now() - startedAt,
    inputTokens: numeric(record.inputTokens),
    outputTokens: numeric(record.outputTokens),
    totalTokens,
    estimatedCost: numeric(data?.total_price) ?? numeric(record.estimatedCost),
    currency: typeof data?.currency === "string" ? data.currency : typeof record.currency === "string" ? record.currency : undefined
  };
}

function failure<T>(status: "unavailable" | "timeout" | "rate_limited" | "invalid_output" | "configuration_error" | "error", safeErrorCode: ProductionLLMErrorCode, startedAt: number): ProductionLLMResult<T> {
  return { status, safeErrorCode, usage: { latencyMs: Date.now() - startedAt } };
}

function parseStructured(value: unknown): unknown | undefined {
  if (typeof value === "string") {
    if (value.length > MAXIMUM_RESPONSE_BYTES) return undefined;
    try { value = JSON.parse(value); } catch { return undefined; }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  if (JSON.stringify(value).length > MAXIMUM_RESPONSE_BYTES) return undefined;
  return value;
}

export class DifyProductionLLMProvider implements ProductionLLMProvider {
  readonly providerName = PROVIDER;
  readonly modelId: string;

  constructor(private readonly config: DifyProductionConfig) {
    this.modelId = config.modelId;
  }

  capabilities(): ProductionLLMCapabilities {
    return {
      provider: this.providerName,
      modelId: this.modelId,
      structuredOutput: true,
      textOutput: true,
      toolCalling: false,
      transport: "http",
      timeoutMs: this.config.timeoutMs,
      retryOwnedByCaller: true,
      credentialPresent: Boolean(this.config.apiKey),
      configurationComplete: true
    };
  }

  async healthCheck(signal?: AbortSignal): Promise<ProductionLLMHealth> {
    const result = await this.invokeStructured<{ ok?: unknown; schemaVersion?: unknown; modelId?: unknown }>({
      operation: "PROVIDER_HEALTH_CHECK",
      schemaName: "marketclaw_provider_health",
      schemaVersion: "marketclaw.provider.health.v1",
      jsonSchema: { type: "object", additionalProperties: false, required: ["ok", "schemaVersion", "modelId"], properties: { ok: { const: true }, schemaVersion: { const: "marketclaw.provider.health.v1" }, modelId: { const: this.modelId } } },
      systemContract: ["Return the requested health object only. Do not use business data or external tools."],
      input: { probe: "marketclaw-structured-output" },
      temperature: 0,
      maximumOutputTokens: 64
    }, signal);
    const exactHealthShape = result.status === "success"
      && Object.keys(result.output).sort().join(",") === "modelId,ok,schemaVersion";
    if (result.status === "success" && exactHealthShape && result.output.ok === true && result.output.schemaVersion === "marketclaw.provider.health.v1" && result.output.modelId === this.modelId) {
      return { status: "ready", provider: this.providerName, modelId: this.modelId, reachable: true, credentialAccepted: true, modelCallable: true, structuredOutputAvailable: true, latencyMs: result.usage.latencyMs };
    }
    const code = result.status === "success" ? "INVALID_STRUCTURED_OUTPUT" : result.safeErrorCode;
    return {
      status: code === "CREDENTIAL_REJECTED" ? "credential_rejected" : code === "INVALID_STRUCTURED_OUTPUT" ? "structured_output_invalid" : "provider_unavailable",
      safeErrorCode: code,
      provider: this.providerName,
      modelId: this.modelId,
      reachable: !["PROVIDER_UNAVAILABLE", "PROVIDER_TIMEOUT"].includes(code),
      credentialAccepted: !["CREDENTIAL_MISSING", "CREDENTIAL_REJECTED"].includes(code),
      modelCallable: false,
      structuredOutputAvailable: false,
      latencyMs: result.usage.latencyMs
    };
  }

  invokeStructured<T = unknown>(request: StructuredInvocation, signal?: AbortSignal): Promise<ProductionLLMResult<T>> {
    return this.invoke<T>(request, "structured", signal);
  }

  invokeText(request: TextInvocation, signal?: AbortSignal): Promise<ProductionLLMResult<string>> {
    return this.invoke<string>(request, "text", signal);
  }

  private async invoke<T>(request: StructuredInvocation | TextInvocation, outputMode: "structured" | "text", parentSignal?: AbortSignal): Promise<ProductionLLMResult<T>> {
    const startedAt = Date.now();
    const controller = new AbortController();
    const abort = () => controller.abort();
    parentSignal?.addEventListener("abort", abort, { once: true });
    if (parentSignal?.aborted) controller.abort();
    const timer = setTimeout(abort, this.config.timeoutMs);
    const body = {
      inputs: {
        marketclaw_operation: request.operation,
        marketclaw_model_id: this.modelId,
        marketclaw_output_mode: outputMode,
        marketclaw_schema_name: "schemaName" in request ? request.schemaName : "text",
        marketclaw_schema_version: "schemaVersion" in request ? request.schemaVersion : "text.v1",
        marketclaw_json_schema: "jsonSchema" in request ? JSON.stringify(request.jsonSchema) : "",
        marketclaw_system_contract: JSON.stringify(request.systemContract),
        marketclaw_input: JSON.stringify(request.input),
        marketclaw_temperature: request.temperature,
        marketclaw_maximum_output_tokens: request.maximumOutputTokens
      },
      response_mode: "blocking",
      user: `mc-v3-${createHash("sha256").update(this.config.workflowIdentifier).digest("hex").slice(0, 12)}`
    };
    const serializedBody = JSON.stringify(body);
    if (Buffer.byteLength(serializedBody, "utf8") > MAXIMUM_REQUEST_BYTES) {
      clearTimeout(timer);
      parentSignal?.removeEventListener("abort", abort);
      return failure("error", "REQUEST_REJECTED", startedAt);
    }
    try {
      const response = await this.config.transport(`${this.config.baseUrl}/v1/workflows/run`, {
        method: "POST",
        headers: { Authorization: `Bearer ${this.config.apiKey}`, "Content-Type": "application/json" },
        body: serializedBody,
        signal: controller.signal
      });
      if (controller.signal.aborted) return failure("timeout", "PROVIDER_TIMEOUT", startedAt);
      if ([401, 403].includes(response.status)) return failure("configuration_error", "CREDENTIAL_REJECTED", startedAt);
      if (response.status === 404) return failure("configuration_error", "MODEL_OR_WORKFLOW_NOT_FOUND", startedAt);
      if (response.status === 408) return failure("timeout", "PROVIDER_TIMEOUT", startedAt);
      if (response.status === 429) return failure("rate_limited", "PROVIDER_RATE_LIMITED", startedAt);
      if (!response.ok) return failure("unavailable", "PROVIDER_UNAVAILABLE", startedAt);
      let envelope: DifyEnvelope;
      try {
        envelope = await response.json() as DifyEnvelope;
      } catch {
        return outputMode === "structured"
          ? failure("invalid_output", "INVALID_STRUCTURED_OUTPUT", startedAt)
          : failure("invalid_output", "INVALID_TEXT_OUTPUT", startedAt);
      }
      if (envelope.data?.status !== "succeeded") return failure("unavailable", "PROVIDER_UNAVAILABLE", startedAt);
      const providerUsage = usage(envelope, startedAt);
      if (outputMode === "text") {
        const output = envelope.data.outputs?.marketclaw_text;
        if (typeof output !== "string" || !output.trim() || output.length > MAXIMUM_RESPONSE_BYTES) return { status: "invalid_output", safeErrorCode: "INVALID_TEXT_OUTPUT", usage: providerUsage };
        return { status: "success", output: output as T, usage: providerUsage };
      }
      const output = parseStructured(envelope.data.outputs?.marketclaw_response);
      if (!output) return { status: "invalid_output", safeErrorCode: "INVALID_STRUCTURED_OUTPUT", usage: providerUsage };
      return { status: "success", output: output as T, usage: providerUsage };
    } catch {
      return controller.signal.aborted ? failure("timeout", "PROVIDER_TIMEOUT", startedAt) : failure("unavailable", "PROVIDER_UNAVAILABLE", startedAt);
    } finally {
      clearTimeout(timer);
      parentSignal?.removeEventListener("abort", abort);
    }
  }
}
