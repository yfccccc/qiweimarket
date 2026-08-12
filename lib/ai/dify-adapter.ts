import type { AdvisorAnalysis, Customer } from "@/lib/types";

export const DIFY_ADAPTER_ENABLED = false as const;
export const DIFY_OUTPUT_SCHEMA_VERSION = "marketclaw.dify.phase1.v1" as const;

export type AiCapabilityTask = "material_retrieval" | "advisor_analysis";

export type DifyFallbackStatus =
  | "disabled"
  | "provider_unavailable"
  | "timeout"
  | "cancelled"
  | "rate_limited"
  | "schema_invalid"
  | "invalid_response"
  | "unauthorized_scope"
  | "configuration_error"
  | "circuit_open"
  | "fallback_provider"
  | "local_material_fallback";

export type DifyAdapterStatus = "success" | DifyFallbackStatus;

export type RedactedMessage = {
  role: "sales" | "customer" | "system";
  content: string;
  occurredAt?: string;
};

export type RedactedCustomerSnapshot = {
  stage?: string;
  intent?: string;
  need?: string;
  blockers?: string[];
};

export type DifyAdapterRequest = {
  traceId: string;
  enterpriseId: string;
  businessPackId: string;
  operatorId: string;
  task: AiCapabilityTask;
  locale: string;
  allowedDatasetIds: string[];
  conversationSummary?: string;
  recentMessagesRedacted?: RedactedMessage[];
  customerSnapshotRedacted?: RedactedCustomerSnapshot;
  customerId?: string;
  outputSchemaVersion: typeof DIFY_OUTPUT_SCHEMA_VERSION;
};

export type DifyCitation = {
  datasetId: string;
  documentId: string;
  chunkId: string;
  title: string;
  score: number;
};

export type DifyRecommendedMaterial = {
  materialExternalId: string;
  title: string;
  reason: string;
  citationIds: string[];
};

export type DifyAdvisorAnalysis = {
  customerIntent?: string;
  stage?: string;
  risks: string[];
  suggestedActions: string[];
  followupSummary?: string;
};

export type DifyReplyVariants = {
  short: string;
  standard: string;
  deep: string;
};

export type DifyUsage = {
  latencyMs?: number;
  tokens?: number;
  cost?: number;
};

export type DifyAdapterResponse = {
  status: DifyAdapterStatus;
  citations: DifyCitation[];
  recommendedMaterials: DifyRecommendedMaterial[];
  analysis: DifyAdvisorAnalysis;
  replyVariants: DifyReplyVariants;
  usage: DifyUsage;
  warnings: string[];
};

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; status: DifyFallbackStatus; errors: string[] };

export type DifyAdapterRunner = (request: DifyAdapterRequest) => Promise<DifyAdapterResponse>;

export type ProviderRunnerStatus =
  | "success"
  | "disabled"
  | "timeout"
  | "cancelled"
  | "unavailable"
  | "rate_limited"
  | "invalid_response"
  | "scope_violation"
  | "configuration_error"
  | "internal_error";

export type SafeProviderErrorCode =
  | "PROVIDER_DISABLED"
  | "PROVIDER_NOT_CONFIGURED"
  | "PROVIDER_TIMEOUT"
  | "PROVIDER_CANCELLED"
  | "PROVIDER_UNAVAILABLE"
  | "PROVIDER_RATE_LIMITED"
  | "PROVIDER_INVALID_RESPONSE"
  | "PROVIDER_SCOPE_VIOLATION"
  | "PROVIDER_SCHEMA_MISMATCH"
  | "PROVIDER_INTERNAL_ERROR"
  | "PROVIDER_FALLBACK_USED";

export type RedactedProviderTelemetry = {
  requestId: string;
  traceId: string;
  provider: string;
  status: ProviderRunnerStatus;
  safeErrorCode?: SafeProviderErrorCode;
  latencyMs: number;
  timeoutMs: number;
  fallbackUsed: boolean;
  referencedDatasetCount: number;
  referencedMaterialCount: number;
  validationPassed: boolean;
  configurationVersion: string;
};

export type ProviderExecutionContext = {
  requestId: string;
  traceId: string;
  tenantReference: string;
  timeoutMs: number;
  signal: AbortSignal;
  configurationVersion: string;
  allowedDatasetIds: string[];
  allowedMaterialExternalIds: string[];
};

export type ProviderRawResult =
  | {
      status: "success";
      rawResponse: unknown;
      latencyMs?: number;
    }
  | {
      status: Exclude<ProviderRunnerStatus, "success">;
      safeErrorCode: SafeProviderErrorCode;
      latencyMs?: number;
    };

export type ProviderExecutionResult = {
  status: ProviderRunnerStatus;
  response?: DifyAdapterResponse;
  safeErrorCode?: SafeProviderErrorCode;
  latencyMs: number;
  fallbackEligible: boolean;
  referencedDatasetIds: string[];
  referencedMaterialExternalIds: string[];
  telemetry: RedactedProviderTelemetry;
  warnings: string[];
};

export type ProviderRunner = {
  providerName: string;
  runnerKind: "disabled" | "fake" | "future_http";
  run: (request: DifyAdapterRequest, context: ProviderExecutionContext) => Promise<ProviderRawResult>;
};

export type DifyEntrypointConfig = {
  enabled?: boolean;
  runner?: DifyAdapterRunner;
  providerRunner?: ProviderRunner;
  providerTimeoutMs?: number;
  providerRequestId?: string;
  providerConfigurationVersion?: string;
};

export type DifyAdvisorEntrypointInput = {
  traceId: string;
  enterpriseId: string;
  businessPackId: string;
  operatorId: string;
  customer: Customer;
  communication: string;
  allowedDatasetIds: string[];
  allowedMaterialExternalIds: string[];
  localAnalysis: AdvisorAnalysis;
  config?: DifyEntrypointConfig;
};

export type DifyAdvisorEntrypointResult = {
  analysis: AdvisorAnalysis;
  adapterStatus: DifyAdapterStatus;
  adapterResponseAccepted: boolean;
  fallbackUsed: boolean;
  warnings: string[];
};

export const DEFAULT_DIFY_PROVIDER_TIMEOUT_MS = 6000;
export const DEFAULT_DIFY_PROVIDER_CONFIGURATION_VERSION = "phase6-disabled";

export class DisabledProviderRunner implements ProviderRunner {
  readonly providerName = "disabled";
  readonly runnerKind = "disabled" as const;

  async run(request: DifyAdapterRequest, context: ProviderExecutionContext): Promise<ProviderRawResult> {
    if (context.signal.aborted) {
      return {
        status: "cancelled",
        safeErrorCode: "PROVIDER_CANCELLED",
        latencyMs: 0
      };
    }

    const validation = validateDifyAdapterRequest(request);
    if (!validation.ok) {
      return {
        status: "invalid_response",
        safeErrorCode: "PROVIDER_SCHEMA_MISMATCH",
        latencyMs: 0
      };
    }

    return {
      status: "disabled",
      safeErrorCode: "PROVIDER_DISABLED",
      latencyMs: 0
    };
  }
}

export type FakeProviderRunnerScenario =
  | "success"
  | "delayed_success"
  | "timeout"
  | "cancelled"
  | "throw"
  | "invalid_response"
  | "unknown_dataset"
  | "unknown_material"
  | "empty_material_allowlist"
  | "blank_material_id"
  | "invalid_material_type"
  | "mixed_material_ids"
  | "unavailable"
  | "rate_limited"
  | "configuration_error";

export type FakeProviderRunnerOptions = {
  scenario?: FakeProviderRunnerScenario;
  delayMs?: number;
  response?: unknown;
};

export class FakeProviderRunner implements ProviderRunner {
  readonly providerName = "fake";
  readonly runnerKind = "fake" as const;
  private readonly scenario: FakeProviderRunnerScenario;
  private readonly delayMs: number;
  private readonly response?: unknown;

  constructor(options: FakeProviderRunnerOptions = {}) {
    this.scenario = options.scenario ?? "success";
    this.delayMs = options.delayMs ?? 0;
    this.response = options.response;
  }

  async run(request: DifyAdapterRequest, context: ProviderExecutionContext): Promise<ProviderRawResult> {
    const startedAt = Date.now();
    if (context.signal.aborted) return fakeCancelledResult(startedAt);

    const delayMs = this.scenario === "timeout" && this.delayMs === 0 ? context.timeoutMs + 25 : this.delayMs;
    if (delayMs > 0) {
      await waitForFakeDelay(delayMs);
      if (context.signal.aborted) return fakeCancelledResult(startedAt);
    }

    if (this.scenario === "cancelled" || context.signal.aborted) return fakeCancelledResult(startedAt);
    if (this.scenario === "throw") throw new Error("fake provider failure with sensitive detail that must not leak");
    if (this.scenario === "unavailable") return fakeErrorResult("unavailable", "PROVIDER_UNAVAILABLE", startedAt);
    if (this.scenario === "rate_limited") return fakeErrorResult("rate_limited", "PROVIDER_RATE_LIMITED", startedAt);
    if (this.scenario === "configuration_error") return fakeErrorResult("configuration_error", "PROVIDER_NOT_CONFIGURED", startedAt);
    if (this.scenario === "invalid_response") return { status: "success", rawResponse: { status: "success", malformed: true }, latencyMs: Date.now() - startedAt };

    return {
      status: "success",
      rawResponse: this.response ?? fakeResponseForScenario(this.scenario, context),
      latencyMs: Date.now() - startedAt
    };
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === "string");
}

function pushIfMissing(errors: string[], condition: boolean, message: string) {
  if (!condition) errors.push(message);
}

function isAllowedTask(value: unknown): value is AiCapabilityTask {
  return value === "material_retrieval" || value === "advisor_analysis";
}

export function validateDifyAdapterRequest(input: unknown): ValidationResult<DifyAdapterRequest> {
  if (!isRecord(input)) return { ok: false, status: "schema_invalid", errors: ["request must be an object"] };

  const errors: string[] = [];
  pushIfMissing(errors, isNonEmptyString(input.traceId), "traceId is required");
  pushIfMissing(errors, isNonEmptyString(input.enterpriseId), "enterpriseId is required");
  pushIfMissing(errors, isNonEmptyString(input.businessPackId), "businessPackId is required");
  pushIfMissing(errors, isNonEmptyString(input.operatorId), "operatorId is required");
  pushIfMissing(errors, isAllowedTask(input.task), "task must be material_retrieval or advisor_analysis");
  pushIfMissing(errors, isNonEmptyString(input.locale), "locale is required");
  pushIfMissing(errors, input.outputSchemaVersion === DIFY_OUTPUT_SCHEMA_VERSION, "unknown outputSchemaVersion");
  pushIfMissing(errors, isStringArray(input.allowedDatasetIds), "allowedDatasetIds must be provided by MarketClaw");

  if (isStringArray(input.allowedDatasetIds) && input.allowedDatasetIds.length === 0) {
    errors.push("allowedDatasetIds cannot be empty");
  }
  if (isStringArray(input.allowedDatasetIds) && input.allowedDatasetIds.some(item => !item.trim())) {
    errors.push("allowedDatasetIds cannot contain blank dataset ids");
  }

  if (Object.prototype.hasOwnProperty.call(input, "customerName")) errors.push("customerName is not allowed in Dify requests");
  if (Object.prototype.hasOwnProperty.call(input, "phone")) errors.push("phone is not allowed in Dify requests");
  if (Object.prototype.hasOwnProperty.call(input, "address")) errors.push("address is not allowed in Dify requests");
  if (Object.prototype.hasOwnProperty.call(input, "rawChat")) errors.push("rawChat is not allowed in Dify requests");
  if (Object.prototype.hasOwnProperty.call(input, "fullConversation")) errors.push("fullConversation is not allowed in Dify requests");

  if (errors.length > 0) return { ok: false, status: "schema_invalid", errors };
  return { ok: true, value: input as DifyAdapterRequest };
}

function validateCitations(citations: unknown, allowedDatasetIds: string[], errors: string[]) {
  pushIfMissing(errors, Array.isArray(citations), "citations must be an array");
  if (!Array.isArray(citations)) return;

  for (const [index, citation] of citations.entries()) {
    if (!isRecord(citation)) {
      errors.push(`citations[${index}] must be an object`);
      continue;
    }
    pushIfMissing(errors, isNonEmptyString(citation.datasetId), `citations[${index}].datasetId is required`);
    if (isNonEmptyString(citation.datasetId) && !allowedDatasetIds.includes(citation.datasetId)) {
      errors.push(`citations[${index}].datasetId is outside allowedDatasetIds`);
    }
    pushIfMissing(errors, isNonEmptyString(citation.documentId), `citations[${index}].documentId is required`);
    pushIfMissing(errors, isNonEmptyString(citation.chunkId), `citations[${index}].chunkId is required`);
    pushIfMissing(errors, isNonEmptyString(citation.title), `citations[${index}].title is required`);
    pushIfMissing(errors, typeof citation.score === "number" && Number.isFinite(citation.score), `citations[${index}].score must be a number`);
  }
}

function validateMaterials(materials: unknown, allowedMaterialExternalIds: string[], errors: string[]) {
  pushIfMissing(errors, Array.isArray(materials), "recommendedMaterials must be an array");
  if (!Array.isArray(materials)) return;

  for (const [index, material] of materials.entries()) {
    if (!isRecord(material)) {
      errors.push(`recommendedMaterials[${index}] must be an object`);
      continue;
    }
    pushIfMissing(errors, isNonEmptyString(material.materialExternalId), `recommendedMaterials[${index}].materialExternalId is required`);
    if (isNonEmptyString(material.materialExternalId) && !allowedMaterialExternalIds.includes(material.materialExternalId)) {
      errors.push(`recommendedMaterials[${index}].materialExternalId is not authorized`);
    }
    pushIfMissing(errors, isNonEmptyString(material.title), `recommendedMaterials[${index}].title is required`);
    pushIfMissing(errors, isNonEmptyString(material.reason), `recommendedMaterials[${index}].reason is required`);
    pushIfMissing(errors, isStringArray(material.citationIds), `recommendedMaterials[${index}].citationIds must be an array`);
  }
}

export function validateDifyAdapterResponse(input: unknown, allowedDatasetIds: string[], allowedMaterialExternalIds: string[]): ValidationResult<DifyAdapterResponse> {
  if (!isRecord(input)) return { ok: false, status: "schema_invalid", errors: ["response must be an object"] };

  const errors: string[] = [];
  pushIfMissing(errors, isStringArray(allowedDatasetIds), "allowedDatasetIds must be provided by MarketClaw");
  pushIfMissing(errors, isStringArray(allowedMaterialExternalIds), "allowedMaterialExternalIds must be provided by MarketClaw");
  if (isStringArray(allowedMaterialExternalIds) && allowedMaterialExternalIds.some(item => !item.trim())) {
    errors.push("allowedMaterialExternalIds cannot contain blank material ids");
  }

  const safeAllowedDatasetIds = isStringArray(allowedDatasetIds) ? allowedDatasetIds : [];
  const safeAllowedMaterialExternalIds = isStringArray(allowedMaterialExternalIds) ? allowedMaterialExternalIds : [];
  validateCitations(input.citations, safeAllowedDatasetIds, errors);
  validateMaterials(input.recommendedMaterials, safeAllowedMaterialExternalIds, errors);
  pushIfMissing(errors, isRecord(input.analysis), "analysis must be an object");
  pushIfMissing(errors, isRecord(input.replyVariants), "replyVariants must be an object");
  pushIfMissing(errors, isRecord(input.usage), "usage must be an object");
  pushIfMissing(errors, Array.isArray(input.warnings), "warnings must be an array");
  pushIfMissing(errors, input.status === "success" || isFallbackStatus(input.status), "status is invalid");

  if (isRecord(input.analysis)) {
    pushIfMissing(errors, isStringArray(input.analysis.risks), "analysis.risks must be an array");
    pushIfMissing(errors, isStringArray(input.analysis.suggestedActions), "analysis.suggestedActions must be an array");
  }

  if (isRecord(input.replyVariants)) {
    for (const field of ["short", "standard", "deep"] as const) {
      const value = input.replyVariants[field];
      pushIfMissing(errors, isNonEmptyString(value), `replyVariants.${field} must be non-empty natural language`);
      if (isRecord(value)) errors.push(`replyVariants.${field} cannot be an object`);
    }
  }

  if (errors.length > 0) return { ok: false, status: "schema_invalid", errors };
  return { ok: true, value: input as DifyAdapterResponse };
}

export function isFallbackStatus(value: unknown): value is DifyFallbackStatus {
  return (
    value === "disabled" ||
    value === "provider_unavailable" ||
    value === "timeout" ||
    value === "cancelled" ||
    value === "rate_limited" ||
    value === "schema_invalid" ||
    value === "invalid_response" ||
    value === "unauthorized_scope" ||
    value === "configuration_error" ||
    value === "circuit_open" ||
    value === "fallback_provider" ||
    value === "local_material_fallback"
  );
}

export const disabledProviderRunner = new DisabledProviderRunner();

export async function executeProviderRunner(
  runner: ProviderRunner,
  request: DifyAdapterRequest,
  context: Omit<ProviderExecutionContext, "signal"> & { signal?: AbortSignal }
): Promise<ProviderExecutionResult> {
  const startedAt = Date.now();
  if (context.signal?.aborted) {
    return providerExecutionError(runner, context, "cancelled", "PROVIDER_CANCELLED", startedAt);
  }

  const controller = new AbortController();
  const abortFromParent = () => controller.abort();
  context.signal?.addEventListener("abort", abortFromParent, { once: true });

  let timedOut = false;
  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
  let cancelListener: (() => void) | undefined;
  const executionContext: ProviderExecutionContext = {
    ...context,
    signal: controller.signal
  };

  const timeoutPromise = new Promise<ProviderExecutionResult>(resolve => {
    timeoutHandle = setTimeout(() => {
      timedOut = true;
      controller.abort();
      resolve(providerExecutionError(runner, executionContext, "timeout", "PROVIDER_TIMEOUT", startedAt));
    }, context.timeoutMs);
  });

  const cancelPromise = new Promise<ProviderExecutionResult>(resolve => {
    cancelListener = () => {
      if (!timedOut) {
        controller.abort();
        resolve(providerExecutionError(runner, executionContext, "cancelled", "PROVIDER_CANCELLED", startedAt));
      }
    };
    context.signal?.addEventListener("abort", cancelListener, { once: true });
  });

  const runnerPromise = runner
    .run(request, executionContext)
    .then(result => {
      if (timedOut) return providerExecutionError(runner, executionContext, "timeout", "PROVIDER_TIMEOUT", startedAt);
      return normalizeProviderRawResult(runner, executionContext, result, startedAt);
    })
    .catch(() => {
      if (timedOut) return providerExecutionError(runner, executionContext, "timeout", "PROVIDER_TIMEOUT", startedAt);
      return providerExecutionError(runner, executionContext, "internal_error", "PROVIDER_INTERNAL_ERROR", startedAt);
    });

  try {
    return await Promise.race([runnerPromise, timeoutPromise, cancelPromise]);
  } finally {
    if (timeoutHandle) clearTimeout(timeoutHandle);
    if (cancelListener) context.signal?.removeEventListener("abort", cancelListener);
    context.signal?.removeEventListener("abort", abortFromParent);
  }
}

function normalizeProviderRawResult(
  runner: ProviderRunner,
  context: ProviderExecutionContext,
  result: ProviderRawResult,
  startedAt: number
): ProviderExecutionResult {
  if (result.status !== "success") {
    return providerExecutionError(runner, context, result.status, result.safeErrorCode, startedAt, result.latencyMs);
  }

  const validation = validateDifyAdapterResponse(result.rawResponse, context.allowedDatasetIds, context.allowedMaterialExternalIds);
  if (!validation.ok) {
    const scopeViolation = validation.errors.some(error => error.includes("outside allowedDatasetIds") || error.includes("materialExternalId"));
    return providerExecutionError(
      runner,
      context,
      scopeViolation ? "scope_violation" : "invalid_response",
      scopeViolation ? "PROVIDER_SCOPE_VIOLATION" : "PROVIDER_INVALID_RESPONSE",
      startedAt,
      result.latencyMs,
      validation.errors
    );
  }

  const referencedDatasetIds = uniqueStrings(validation.value.citations.map(citation => citation.datasetId));
  const referencedMaterialExternalIds = uniqueStrings(validation.value.recommendedMaterials.map(material => material.materialExternalId));
  const latencyMs = result.latencyMs ?? Date.now() - startedAt;
  return {
    status: "success",
    response: validation.value,
    latencyMs,
    fallbackEligible: false,
    referencedDatasetIds,
    referencedMaterialExternalIds,
    telemetry: buildProviderTelemetry(runner, context, "success", undefined, latencyMs, false, referencedDatasetIds.length, referencedMaterialExternalIds.length, true),
    warnings: validation.value.warnings
  };
}

function providerExecutionError(
  runner: ProviderRunner,
  context: Omit<ProviderExecutionContext, "signal">,
  status: Exclude<ProviderRunnerStatus, "success">,
  safeErrorCode: SafeProviderErrorCode,
  startedAt: number,
  explicitLatencyMs?: number,
  validationErrors: string[] = []
): ProviderExecutionResult {
  const latencyMs = explicitLatencyMs ?? Date.now() - startedAt;
  const safeWarning = safeProviderWarning(status, validationErrors);
  return {
    status,
    safeErrorCode,
    latencyMs,
    fallbackEligible: true,
    referencedDatasetIds: [],
    referencedMaterialExternalIds: [],
    telemetry: buildProviderTelemetry(runner, context, status, safeErrorCode, latencyMs, true, 0, 0, false),
    warnings: [safeWarning]
  };
}

function buildProviderTelemetry(
  runner: ProviderRunner,
  context: Omit<ProviderExecutionContext, "signal">,
  status: ProviderRunnerStatus,
  safeErrorCode: SafeProviderErrorCode | undefined,
  latencyMs: number,
  fallbackUsed: boolean,
  referencedDatasetCount: number,
  referencedMaterialCount: number,
  validationPassed: boolean
): RedactedProviderTelemetry {
  return {
    requestId: context.requestId,
    traceId: context.traceId,
    provider: runner.providerName,
    status,
    safeErrorCode,
    latencyMs,
    timeoutMs: context.timeoutMs,
    fallbackUsed,
    referencedDatasetCount,
    referencedMaterialCount,
    validationPassed,
    configurationVersion: context.configurationVersion
  };
}

function safeProviderWarning(status: ProviderRunnerStatus, validationErrors: string[]) {
  if (status === "disabled") return "Dify provider is disabled; preserved MarketClaw local fallback.";
  if (status === "timeout") return "Dify provider timed out; preserved MarketClaw local fallback.";
  if (status === "cancelled") return "Dify provider was cancelled; preserved MarketClaw local fallback.";
  if (status === "unavailable") return "Dify provider is unavailable; preserved MarketClaw local fallback.";
  if (status === "rate_limited") return "Dify provider is rate limited; preserved MarketClaw local fallback.";
  if (status === "configuration_error") return "Dify provider is not configured; preserved MarketClaw local fallback.";
  if (status === "scope_violation") return "Dify provider response failed MarketClaw authorization scope validation.";
  if (status === "invalid_response") return validationErrors.length ? "Dify provider response failed MarketClaw schema validation." : "Dify provider response was invalid.";
  return "Dify provider failed safely; preserved MarketClaw local fallback.";
}

function mapProviderStatusToAdapterStatus(status: ProviderRunnerStatus): DifyAdapterStatus {
  if (status === "success") return "success";
  if (status === "unavailable") return "provider_unavailable";
  if (status === "scope_violation") return "unauthorized_scope";
  if (status === "internal_error") return "fallback_provider";
  return status;
}

function uniqueStrings(values: string[]) {
  return Array.from(new Set(values));
}

function waitForFakeDelay(delayMs: number) {
  return new Promise<void>(resolve => {
    setTimeout(resolve, delayMs);
  });
}

function fakeCancelledResult(startedAt: number): ProviderRawResult {
  return {
    status: "cancelled",
    safeErrorCode: "PROVIDER_CANCELLED",
    latencyMs: Date.now() - startedAt
  };
}

function fakeErrorResult(status: Exclude<ProviderRunnerStatus, "success">, safeErrorCode: SafeProviderErrorCode, startedAt: number): ProviderRawResult {
  return {
    status,
    safeErrorCode,
    latencyMs: Date.now() - startedAt
  };
}

function fakeResponseForScenario(scenario: FakeProviderRunnerScenario, context: ProviderExecutionContext): DifyAdapterResponse {
  const datasetId = scenario === "unknown_dataset" ? "fake-unauthorized-dataset" : context.allowedDatasetIds[0];
  let materialExternalId: unknown = context.allowedMaterialExternalIds[0];
  if (scenario === "unknown_material" || scenario === "empty_material_allowlist") materialExternalId = "fake-unauthorized-material";
  if (scenario === "blank_material_id") materialExternalId = "   ";
  if (scenario === "invalid_material_type") materialExternalId = 123;

  const recommendedMaterials: unknown[] = [
    {
      materialExternalId,
      title: "Fake authorized material",
      reason: "Test-only fake provider material recommendation.",
      citationIds: ["fake-citation-1"]
    }
  ];
  if (scenario === "mixed_material_ids") {
    recommendedMaterials.push({
      materialExternalId: "fake-unauthorized-material",
      title: "Fake unauthorized material",
      reason: "Test-only fake mixed scope violation.",
      citationIds: []
    });
  }

  return {
    status: "success",
    citations: [
      {
        datasetId,
        documentId: "fake-doc-1",
        chunkId: "fake-chunk-1",
        title: "Fake test citation",
        score: 0.8
      }
    ],
    recommendedMaterials: recommendedMaterials as DifyRecommendedMaterial[],
    analysis: {
      customerIntent: "fake-test-intent",
      stage: "fake-test-stage",
      risks: ["fake-test-risk"],
      suggestedActions: ["fake-test-action"],
      followupSummary: "fake-test-summary"
    },
    replyVariants: {
      short: "Fake short reply.",
      standard: "Fake standard reply.",
      deep: "Fake deep reply."
    },
    usage: {
      latencyMs: 1,
      tokens: 10,
      cost: 0
    },
    warnings: ["fake provider result for local tests only"]
  };
}

export async function runDisabledDifyAdapter(request: DifyAdapterRequest): Promise<DifyAdapterResponse> {
  const validation = validateDifyAdapterRequest(request);
  if (!validation.ok) {
    return emptyDifyResponse("schema_invalid", validation.errors);
  }

  return emptyDifyResponse("disabled", ["Dify adapter is disabled by default in Phase 1. MarketClaw must use existing local/AI fallback paths."]);
}

export async function runDifyAdvisorEntrypoint(input: DifyAdvisorEntrypointInput): Promise<DifyAdvisorEntrypointResult> {
  const request: DifyAdapterRequest = {
    traceId: input.traceId,
    enterpriseId: input.enterpriseId,
    businessPackId: input.businessPackId,
    operatorId: input.operatorId,
    task: "advisor_analysis",
    locale: "zh-CN",
    allowedDatasetIds: input.allowedDatasetIds,
    conversationSummary: input.communication.trim().slice(0, 500),
    recentMessagesRedacted: input.communication.trim() ? [{ role: "customer", content: input.communication.trim().slice(0, 500) }] : [],
    customerSnapshotRedacted: {
      stage: `根据此前记录：${input.customer.stage}`,
      need: `根据此前记录的历史核心需求：${input.customer.coreNeed}`,
      blockers: input.customer.obstacle ? [`根据此前记录的历史障碍：${input.customer.obstacle}`] : []
    },
    customerId: input.customer.id,
    outputSchemaVersion: DIFY_OUTPUT_SCHEMA_VERSION
  };

  const requestValidation = validateDifyAdapterRequest(request);
  if (!requestValidation.ok) {
    return preserveLocalAnalysis(input.localAnalysis, "schema_invalid", requestValidation.errors);
  }

  if (input.config?.runner) {
    return runLegacyDifyAdapterRunner(input, requestValidation.value);
  }

  if (input.config?.enabled && !input.config.providerRunner) {
    return preserveLocalAnalysis(input.localAnalysis, "provider_unavailable", ["Dify adapter was explicitly enabled but no provider runner was supplied; preserved local analysis."]);
  }

  const providerRunner = input.config?.providerRunner ?? disabledProviderRunner;
  try {
    const providerResult = await executeProviderRunner(providerRunner, requestValidation.value, {
      requestId: input.config?.providerRequestId ?? input.traceId,
      traceId: input.traceId,
      tenantReference: input.enterpriseId,
      timeoutMs: input.config?.providerTimeoutMs ?? DEFAULT_DIFY_PROVIDER_TIMEOUT_MS,
      configurationVersion: input.config?.providerConfigurationVersion ?? DEFAULT_DIFY_PROVIDER_CONFIGURATION_VERSION,
      allowedDatasetIds: input.allowedDatasetIds,
      allowedMaterialExternalIds: input.allowedMaterialExternalIds
    });

    if (providerResult.status !== "success" || !providerResult.response) {
      return preserveLocalAnalysis(input.localAnalysis, mapProviderStatusToAdapterStatus(providerResult.status), providerResult.warnings);
    }

    return {
      analysis: input.localAnalysis,
      adapterStatus: "success",
      adapterResponseAccepted: true,
      fallbackUsed: false,
      warnings: providerResult.response.warnings
    };
  } catch {
    return preserveLocalAnalysis(input.localAnalysis, "fallback_provider", ["Dify adapter runner failed; preserved local analysis."]);
  }
}

async function runLegacyDifyAdapterRunner(input: DifyAdvisorEntrypointInput, request: DifyAdapterRequest): Promise<DifyAdvisorEntrypointResult> {
  const runner = input.config?.runner;
  if (!runner) return preserveLocalAnalysis(input.localAnalysis, "disabled", ["Dify adapter is disabled by default."]);

  try {
    const response = await runner(request);
    if (response.status !== "success") {
      return preserveLocalAnalysis(input.localAnalysis, response.status, response.warnings);
    }

    const responseValidation = validateDifyAdapterResponse(response, input.allowedDatasetIds, input.allowedMaterialExternalIds);
    if (!responseValidation.ok) {
      return preserveLocalAnalysis(input.localAnalysis, responseValidation.status, responseValidation.errors);
    }

    return {
      analysis: input.localAnalysis,
      adapterStatus: "success",
      adapterResponseAccepted: true,
      fallbackUsed: false,
      warnings: responseValidation.value.warnings
    };
  } catch {
    return preserveLocalAnalysis(input.localAnalysis, "fallback_provider", ["Dify adapter runner failed; preserved local analysis."]);
  }
}

async function runUnavailableDifyAdapter(request: DifyAdapterRequest): Promise<DifyAdapterResponse> {
  const validation = validateDifyAdapterRequest(request);
  if (!validation.ok) return emptyDifyResponse("schema_invalid", validation.errors);
  return emptyDifyResponse("provider_unavailable", ["Dify adapter was explicitly enabled but no real provider implementation is configured in Phase 2."]);
}

function preserveLocalAnalysis(analysis: AdvisorAnalysis, status: DifyAdapterStatus, warnings: string[]): DifyAdvisorEntrypointResult {
  return {
    analysis,
    adapterStatus: status,
    adapterResponseAccepted: false,
    fallbackUsed: true,
    warnings
  };
}

export function emptyDifyResponse(status: DifyFallbackStatus, warnings: string[] = []): DifyAdapterResponse {
  return {
    status,
    citations: [],
    recommendedMaterials: [],
    analysis: { risks: [], suggestedActions: [] },
    replyVariants: { short: "", standard: "", deep: "" },
    usage: {},
    warnings
  };
}
