import { NextResponse } from "next/server";
import { requireApplicationIdentity } from "@/lib/auth-mode";
import { prisma } from "@/lib/prisma";
import { configuredSuiteId, thirdPartyConfiguration } from "@/lib/wecom/configuration";
import { createJsSdkSignature } from "@/lib/wecom/provider-client";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const identity = await requireApplicationIdentity();
  const body = await request.json().catch(() => null) as { url?: unknown; type?: unknown } | null;
  const type = body?.type === "agent" ? "agent" : body?.type === "config" ? "config" : null;
  if (!type || typeof body?.url !== "string") return NextResponse.json({ error: "签名请求无效" }, { status: 400 });
  let pageUrl: URL;
  try { pageUrl = new URL(body.url); } catch { return NextResponse.json({ error: "页面地址无效" }, { status: 400 }); }
  const { appOrigin } = thirdPartyConfiguration();
  if (pageUrl.origin !== appOrigin || (!pageUrl.pathname.startsWith("/wecom-sidebar/") && pageUrl.pathname !== "/customers/new")) {
    return NextResponse.json({ error: "页面地址不在企微入口范围" }, { status: 403 });
  }
  pageUrl.hash = "";
  const suiteId = configuredSuiteId();
  const binding = await prisma.wecomEmployeeBinding.findFirst({
    where: {
      suiteId,
      userId: identity.userId,
      enterpriseId: identity.enterpriseId,
      authorization: { authorizationStatus: "active", cancelledAt: null }
    },
    include: { authorization: true }
  });
  if (!binding || !binding.authorization.agentId) return NextResponse.json({ error: "当前员工未绑定可用的企微应用" }, { status: 403 });
  try {
    const signature = await createJsSdkSignature(binding.corpId, pageUrl.toString(), type);
    return NextResponse.json({ corpId: binding.corpId, suiteId, agentId: binding.authorization.agentId, ...signature }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "企微页面签名暂时不可用" }, { status: 503 });
  }
}
