import type { ProductionLLMConfigurationAudit, ProductionLLMProvider } from "@/lib/ai/production-llm-provider";
import {
  auditProductionLLMConfiguration as auditConfiguredAdapter,
  configuredProductionLLMProvider as configuredAdapter
} from "@/lib/ai/volcengine-ark-production-llm-provider";

export function auditConfiguredProductionLLMProvider(): ProductionLLMConfigurationAudit {
  return auditConfiguredAdapter();
}

export function configuredProductionLLMProvider(): ProductionLLMProvider | undefined {
  return configuredAdapter();
}
