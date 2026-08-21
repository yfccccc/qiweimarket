export type ProductionLLMErrorCode =
  | "PROVIDER_NOT_CONFIGURED"
  | "PROVIDER_AUTH_FAILED"
  | "PROVIDER_UNAVAILABLE"
  | "PROVIDER_RATE_LIMITED"
  | "PROVIDER_TIMEOUT"
  | "MODEL_NOT_AVAILABLE"
  | "REQUEST_REJECTED"
  | "INVALID_PROVIDER_RESPONSE"
  | "PROVIDER_INTERNAL_ERROR";

export type ProductionLLMUsage = {
  latencyMs: number;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  estimatedCost?: number;
  currency?: string;
};

export type ProductionLLMCapabilities = {
  provider: string;
  modelId: string;
  structuredOutput: boolean;
  textOutput: boolean;
  toolCalling: boolean;
  transport: "http";
  timeoutMs: number;
  retryOwnedByCaller: boolean;
  credentialPresent: boolean;
  configurationComplete: boolean;
};

export type StructuredInvocation = {
  operation: string;
  schemaName: string;
  schemaVersion: string;
  jsonSchema: Record<string, unknown>;
  systemContract: string[];
  input: unknown;
  temperature: number;
  maximumOutputTokens: number;
};

export type TextInvocation = {
  operation: string;
  systemContract: string[];
  input: unknown;
  temperature: number;
  maximumOutputTokens: number;
};

export type ProductionLLMResult<T> =
  | { status: "success"; output: T; usage: ProductionLLMUsage }
  | { status: "unavailable" | "timeout" | "rate_limited" | "invalid_output" | "configuration_error" | "error"; safeErrorCode: ProductionLLMErrorCode; usage: ProductionLLMUsage };

export type ProductionLLMHealth = {
  status: "ready" | "configuration_blocked" | "authentication_failed" | "provider_unavailable" | "model_unavailable" | "invalid_response";
  safeErrorCode?: ProductionLLMErrorCode;
  provider: string;
  modelId: string;
  reachable: boolean;
  credentialAccepted: boolean;
  modelCallable: boolean;
  structuredOutputAvailable: boolean;
  latencyMs: number | null;
};

export interface ProductionLLMProvider {
  readonly providerName: string;
  readonly modelId: string;
  capabilities(): ProductionLLMCapabilities;
  healthCheck(signal?: AbortSignal): Promise<ProductionLLMHealth>;
  invokeStructured<T = unknown>(request: StructuredInvocation, signal?: AbortSignal): Promise<ProductionLLMResult<T>>;
  invokeText(request: TextInvocation, signal?: AbortSignal): Promise<ProductionLLMResult<string>>;
}

export type ProductionLLMConfigurationAudit = {
  selectedProvider: string;
  selectedModel: string;
  providerConfigured: boolean;
  modelConfigured: boolean;
  baseUrlConfigured: boolean;
  credentialPresent: boolean;
  credentialEnvironmentVariable: string;
  configurationComplete: boolean;
  structuredOutputAdapterAvailable: boolean;
  sameProductionRuntimeValidationPossible: boolean;
  missingConfiguration: string[];
};
