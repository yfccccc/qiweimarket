export const DIFY_ADAPTER_ENABLED = false as const;
export const DIFY_OUTPUT_SCHEMA_VERSION = "marketclaw.dify.phase1.v1" as const;

export type AiCapabilityTask = "material_retrieval" | "advisor_analysis";

export type DifyFallbackStatus =
  | "disabled"
  | "provider_unavailable"
  | "timeout"
  | "schema_invalid"
  | "unauthorized_scope"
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
    value === "schema_invalid" ||
    value === "unauthorized_scope" ||
    value === "circuit_open" ||
    value === "fallback_provider" ||
    value === "local_material_fallback"
  );
}

export async function runDisabledDifyAdapter(request: DifyAdapterRequest): Promise<DifyAdapterResponse> {
  const validation = validateDifyAdapterRequest(request);
  if (!validation.ok) {
    return emptyDifyResponse("schema_invalid", validation.errors);
  }

  return emptyDifyResponse("disabled", ["Dify adapter is disabled by default in Phase 1. MarketClaw must use existing local/AI fallback paths."]);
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
