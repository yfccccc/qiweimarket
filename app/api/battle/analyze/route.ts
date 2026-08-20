import { NextResponse } from "next/server";
import { analyzeCustomer } from "@/lib/battle-store";
import { requireApplicationIdentity } from "@/lib/auth-mode";

export async function POST(request: Request) {
  const identity = await requireApplicationIdentity();
  const body = await request.json().catch(() => null);
  try {
    if (body?.enterpriseId && body.enterpriseId !== identity.enterpriseId) throw new Error("企业上下文不匹配");
    return NextResponse.json({ analysis: await analyzeCustomer({ enterpriseId: identity.enterpriseId, businessPackId: String(body?.businessPackId || ""), customerId: String(body?.customerId || ""), communication: String(body?.communication || "") }) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "分析失败" }, { status: 400 });
  }
}
