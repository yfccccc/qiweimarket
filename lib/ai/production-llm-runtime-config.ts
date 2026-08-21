export const PRODUCTION_LLM_RUNTIME_VARIABLES = [
  "MARKETCLAW_LLM_PROVIDER",
  "MARKETCLAW_LLM_MODEL",
  "MARKETCLAW_LLM_BASE_URL",
  "ARK_API_KEY"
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
      && url.hostname === "ark.cn-beijing.volces.com"
      && url.pathname.replace(/\/$/, "") === "/api/v3"
      && !url.search
      && !url.hash;
  } catch {
    return false;
  }
}

export function productionLLMRuntimeConfigurationStatus(env: EnvironmentLike = process.env) {
  const provider = value(env, "MARKETCLAW_LLM_PROVIDER");
  const model = value(env, "MARKETCLAW_LLM_MODEL");
  const baseUrl = value(env, "MARKETCLAW_LLM_BASE_URL");
  const credential = value(env, "ARK_API_KEY");
  const fields: Record<ProductionLLMRuntimeVariable, RuntimeConfigurationStatus> = {
    MARKETCLAW_LLM_PROVIDER: !provider ? "MISSING" : provider.toLowerCase() === "volcengine-ark" ? "SET" : "INVALID_FORMAT",
    MARKETCLAW_LLM_MODEL: model ? "SET" : "MISSING",
    MARKETCLAW_LLM_BASE_URL: !baseUrl ? "MISSING" : validBaseUrl(baseUrl) ? "SET" : "INVALID_FORMAT",
    ARK_API_KEY: credential ? "SET" : "MISSING"
  };
  return {
    fields,
    complete: Object.values(fields).every(status => status === "SET"),
    secretValueEmitted: false as const
  };
}
