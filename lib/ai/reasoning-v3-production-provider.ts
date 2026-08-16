import type { ProductionLLMProvider } from "@/lib/ai/production-llm-provider";
import type { V3ModelProvider, V3ModelRequest, V3ModelResult } from "@/lib/ai/reasoning-v3-contracts";

export class ProductionV3ModelProvider implements V3ModelProvider {
  readonly providerName: string;
  readonly modelId: string;
  readonly structuredOutputSupported: boolean;
  readonly toolCallingSupported: boolean;

  constructor(private readonly provider: ProductionLLMProvider) {
    const capabilities = provider.capabilities();
    this.providerName = provider.providerName;
    this.modelId = provider.modelId;
    this.structuredOutputSupported = capabilities.structuredOutput;
    this.toolCallingSupported = capabilities.toolCalling;
  }

  async run(request: V3ModelRequest, signal: AbortSignal): Promise<V3ModelResult> {
    const result = await this.provider.invokeStructured({
      operation: request.stage,
      schemaName: `marketclaw_${request.stage.toLowerCase()}`,
      schemaVersion: request.schemaVersion,
      jsonSchema: request.outputSchema,
      systemContract: request.systemContract,
      input: request.input,
      temperature: request.temperature,
      maximumOutputTokens: request.maximumOutputTokens
    }, signal);
    if (result.status === "success") return { status: "success", output: result.output, usage: result.usage };
    if (result.status === "timeout") return { status: "timeout", safeErrorCode: result.safeErrorCode, usage: result.usage };
    if (result.status === "invalid_output") return { status: "invalid_output", safeErrorCode: result.safeErrorCode, usage: result.usage };
    if (["unavailable", "rate_limited", "configuration_error"].includes(result.status)) return { status: "unavailable", safeErrorCode: result.safeErrorCode, usage: result.usage };
    return { status: "error", safeErrorCode: result.safeErrorCode, usage: result.usage };
  }
}
