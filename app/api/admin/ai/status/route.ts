import { NextResponse } from "next/server";
import { requireAdminIdentity, AuthenticationRequiredError, AuthorizationRequiredError } from "@/lib/auth-mode";
import { auditConfiguredProductionLLMProvider } from "@/lib/ai/configured-production-llm-provider";
import { configuredAiPricing } from "@/lib/ai/pricing";
import { knowledgeMvpEnabled } from "@/lib/knowledge/knowledge-mvp";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const identity = await requireAdminIdentity();
    const audit = auditConfiguredProductionLLMProvider();
    const pricing = configuredAiPricing(audit.selectedProvider, audit.selectedModel);
    const lastSuccess = await prisma.aiUsageEvent.findFirst({
      where: { enterpriseId: identity.enterpriseId, status: "success" },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true }
    });
    return NextResponse.json({
      serviceStatus: audit.configurationComplete ? "configured" : "configuration_required",
      provider: audit.selectedProvider,
      model: audit.selectedModel,
      apiConfigured: audit.credentialPresent,
      maskedKey: audit.credentialPresent ? "已配置（仅服务端保存）" : null,
      knowledgeEnabled: knowledgeMvpEnabled(),
      lastSuccessAt: lastSuccess?.createdAt ?? null,
      pricing: pricing ? {
        currency: pricing.currency,
        effectiveFrom: pricing.effectiveFrom,
        verifiedAt: pricing.verifiedAt,
        source: pricing.source,
        tiers: pricing.tiers
      } : null
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthenticationRequiredError) return NextResponse.json({ error: "请重新登录" }, { status: 401 });
    if (error instanceof AuthorizationRequiredError) return NextResponse.json({ error: "当前账号无访问权限" }, { status: 403 });
    throw error;
  }
}
