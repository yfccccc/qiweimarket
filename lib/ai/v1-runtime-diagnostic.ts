import { productionV3Capability, reasoningArchitectureMode, V1_PRODUCTION_MODEL, V1_PRODUCTION_PROVIDER } from "@/lib/ai/reasoning-v3-runtime";

export function v1RuntimeDiagnostic() {
  const capability = productionV3Capability();
  const runtime = reasoningArchitectureMode();
  const candidateValidated = process.env.MARKETCLAW_V3_CANDIDATE_VALIDATED === "true";
  const ready = runtime === "v3"
    && candidateValidated
    && capability.productionLLMAvailable
    && capability.productionProvider === V1_PRODUCTION_PROVIDER
    && capability.productionModelId === V1_PRODUCTION_MODEL;
  return {
    provider: capability.productionProvider,
    model: capability.productionModelId,
    runtime,
    ready,
    candidateValidated,
    secretValueEmitted: false as const
  };
}
