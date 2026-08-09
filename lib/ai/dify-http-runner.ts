import { createHash } from "node:crypto";

import type {
  DifyAdapterRequest,
  DifyAdapterResponse,
  ProviderExecutionContext,
  ProviderRawResult,
  ProviderRunner,
  SafeProviderErrorCode
} from "@/lib/ai/dify-adapter";

type HttpResponseLike = {
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
};

export type DifyHttpTransport = (
  url: string,
  init: {
    method: "POST";
    headers: Record<string, string>;
    body: string;
    signal: AbortSignal;
  }
) => Promise<HttpResponseLike>;

export type DifyHttpRunnerConfig = {
  enabled?: boolean;
  baseUrl?: string;
  apiKey?: string;
  workflowIdentifier?: string;
  configurationVersion?: string;
  maximumInputLength?: number;
  maximumOutputLength?: number;
  transport?: DifyHttpTransport;
};

type DifyBlockingEnvelope = {
  task_id?: unknown;
  workflow_run_id?: unknown;
  data?: {
    status?: unknown;
    outputs?: { marketclaw_response?: unknown };
    elapsed_time?: unknown;
    total_tokens?: unknown;
  };
};

const DEFAULT_MAXIMUM_INPUT_LENGTH = 2_000;
const DEFAULT_MAXIMUM_OUTPUT_LENGTH = 24_000;

export class DifyHttpRunner implements ProviderRunner {
  readonly providerName = "dify";
  readonly runnerKind = "future_http" as const;

  constructor(private readonly config: DifyHttpRunnerConfig = {}) {}

  async run(request: DifyAdapterRequest, context: ProviderExecutionContext): Promise<ProviderRawResult> {
    const startedAt = Date.now();
    if (context.signal.aborted) return error("cancelled", "PROVIDER_CANCELLED", startedAt);
    if (!this.config.enabled) return error("disabled", "PROVIDER_DISABLED", startedAt);

    const configured = validateConfiguration(this.config);
    if (!configured.ok) return error("configuration_error", "PROVIDER_NOT_CONFIGURED", startedAt);

    const body = buildRequestBody(request, context, configured.maximumInputLength, configured.workflowIdentifier);
    if (!body) return error("invalid_response", "PROVIDER_SCHEMA_MISMATCH", startedAt);

    try {
      const response = await configured.transport(`${configured.baseUrl}/v1/workflows/run`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${configured.apiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(body),
        signal: context.signal
      });

      if (context.signal.aborted) return error("cancelled", "PROVIDER_CANCELLED", startedAt);
      if (response.status === 429) return error("rate_limited", "PROVIDER_RATE_LIMITED", startedAt);
      if (!response.ok) return error("unavailable", "PROVIDER_UNAVAILABLE", startedAt);

      const envelope = (await response.json()) as DifyBlockingEnvelope;
      const normalized = normalizeBlockingEnvelope(envelope, configured.maximumOutputLength);
      if (!normalized) return error("invalid_response", "PROVIDER_INVALID_RESPONSE", startedAt);

      return { status: "success", rawResponse: normalized, latencyMs: Date.now() - startedAt };
    } catch {
      if (context.signal.aborted) return error("cancelled", "PROVIDER_CANCELLED", startedAt);
      return error("unavailable", "PROVIDER_UNAVAILABLE", startedAt);
    }
  }
}

function validateConfiguration(config: DifyHttpRunnerConfig):
  | { ok: true; baseUrl: string; apiKey: string; workflowIdentifier: string; maximumInputLength: number; maximumOutputLength: number; transport: DifyHttpTransport }
  | { ok: false } {
  const baseUrl = config.baseUrl?.trim().replace(/\/$/, "");
  const apiKey = config.apiKey?.trim();
  const workflowIdentifier = config.workflowIdentifier?.trim();
  const maximumInputLength = config.maximumInputLength ?? DEFAULT_MAXIMUM_INPUT_LENGTH;
  const maximumOutputLength = config.maximumOutputLength ?? DEFAULT_MAXIMUM_OUTPUT_LENGTH;
  if (!baseUrl || !apiKey || !workflowIdentifier || !config.configurationVersion?.trim() || !config.transport) return { ok: false };
  if (!isApprovedUrl(baseUrl) || maximumInputLength < 1 || maximumInputLength > 10_000 || maximumOutputLength < 1 || maximumOutputLength > 100_000) return { ok: false };
  return { ok: true, baseUrl, apiKey, workflowIdentifier, maximumInputLength, maximumOutputLength, transport: config.transport };
}

function isApprovedUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || (url.protocol === "http:" && (url.hostname === "127.0.0.1" || url.hostname === "localhost"));
  } catch {
    return false;
  }
}

function buildRequestBody(request: DifyAdapterRequest, context: ProviderExecutionContext, maximumInputLength: number, workflowIdentifier: string) {
  const snapshot = request.customerSnapshotRedacted;
  if (!request.conversationSummary || !snapshot?.stage || !snapshot.need) return null;
  const summary = normalizeText(request.conversationSummary, maximumInputLength);
  const stage = normalizeText(snapshot.stage, 120);
  const need = normalizeText(snapshot.need, 500);
  if (!summary || hasSensitiveIdentifier(summary) || !stage || !need) return null;

  return {
    inputs: {
      schema_version: request.outputSchemaVersion,
      request_id: context.requestId,
      trace_id: context.traceId,
      tenant_reference: opaqueReference(context.tenantReference),
      customer_context_summary: summary,
      customer_stage: stage,
      customer_need: need,
      customer_blockers: (snapshot.blockers ?? []).map(value => normalizeText(value, 240)).filter(Boolean),
      allowed_dataset_ids: [...context.allowedDatasetIds],
      allowed_material_external_ids: [...context.allowedMaterialExternalIds],
      locale: request.locale,
      requested_capability: request.task,
      workflow_identifier: workflowIdentifier
    },
    response_mode: "blocking",
    user: opaqueReference(`${context.tenantReference}:${request.operatorId}`)
  };
}

function normalizeBlockingEnvelope(envelope: DifyBlockingEnvelope, maximumOutputLength: number): DifyAdapterResponse | null {
  if (!envelope || envelope.data?.status !== "succeeded") return null;
  let value = envelope.data.outputs?.marketclaw_response;
  if (typeof value === "string") {
    if (value.length > maximumOutputLength) return null;
    try { value = JSON.parse(value); } catch { return null; }
  }
  if (!value || typeof value !== "object") return null;
  const serialized = JSON.stringify(value);
  if (serialized.length > maximumOutputLength) return null;
  return value as DifyAdapterResponse;
}

function normalizeText(value: string, maximumLength: number) {
  const normalized = value.normalize("NFKC").replace(/[\u0000-\u001F\u007F]/g, " ").trim();
  return normalized.length > maximumLength ? "" : normalized;
}

function hasSensitiveIdentifier(value: string) {
  return /(?:\+?86[- ]?)?1[3-9]\d{9}|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(value);
}

function opaqueReference(value: string) {
  return `mc-${createHash("sha256").update(value).digest("hex").slice(0, 16)}`;
}

function error(
  status: "disabled" | "cancelled" | "unavailable" | "rate_limited" | "invalid_response" | "configuration_error",
  safeErrorCode: SafeProviderErrorCode,
  startedAt: number
): ProviderRawResult {
  return { status, safeErrorCode, latencyMs: Date.now() - startedAt };
}
