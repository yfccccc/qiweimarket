export const PRODUCTION_LLM_RUNTIME_VARIABLES = [
  "MARKETCLAW_LLM_PROVIDER",
  "MARKETCLAW_LLM_MODEL",
  "MARKETCLAW_LLM_BASE_URL",
  "MARKETCLAW_LLM_WORKFLOW_ID",
  "MARKETCLAW_LLM_API_KEY"
] as const;

export type ProductionLLMRuntimeVariable = typeof PRODUCTION_LLM_RUNTIME_VARIABLES[number];
export type RuntimeConfigurationStatus = "SET" | "MISSING" | "INVALID_FORMAT";

type EnvironmentLike = Record<string, string | undefined>;

function value(env: EnvironmentLike, name: ProductionLLMRuntimeVariable) {
  return env[name]?.trim() ?? "";
}

function validBaseUrl(raw: string) {
  try {
    const url = new URL(raw);
    return url.protocol === "https:"
      || (url.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname));
  } catch {
    return false;
  }
}

export function productionLLMRuntimeConfigurationStatus(env: EnvironmentLike = process.env) {
  const provider = value(env, "MARKETCLAW_LLM_PROVIDER");
  const model = value(env, "MARKETCLAW_LLM_MODEL");
  const baseUrl = value(env, "MARKETCLAW_LLM_BASE_URL");
  const workflow = value(env, "MARKETCLAW_LLM_WORKFLOW_ID");
  const credential = value(env, "MARKETCLAW_LLM_API_KEY");
  const fields: Record<ProductionLLMRuntimeVariable, RuntimeConfigurationStatus> = {
    MARKETCLAW_LLM_PROVIDER: !provider ? "MISSING" : provider.toLowerCase() === "dify" ? "SET" : "INVALID_FORMAT",
    MARKETCLAW_LLM_MODEL: model ? "SET" : "MISSING",
    MARKETCLAW_LLM_BASE_URL: !baseUrl ? "MISSING" : validBaseUrl(baseUrl) ? "SET" : "INVALID_FORMAT",
    MARKETCLAW_LLM_WORKFLOW_ID: workflow ? "SET" : "MISSING",
    MARKETCLAW_LLM_API_KEY: credential ? "SET" : "MISSING"
  };
  return {
    fields,
    complete: Object.values(fields).every(status => status === "SET"),
    secretValueEmitted: false as const
  };
}
