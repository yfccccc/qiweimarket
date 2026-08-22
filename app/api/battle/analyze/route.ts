import { NextResponse } from "next/server";
import { analyzeCustomer } from "@/lib/battle-store";
import { requireApplicationIdentity } from "@/lib/auth-mode";

const MAXIMUM_COMMUNICATION_CHARACTERS = 4_000;

export async function POST(request: Request) {
  const identity = await requireApplicationIdentity();
  const body = await request.json().catch(() => null);
  try {
    if (body?.enterpriseId && body.enterpriseId !== identity.enterpriseId) throw new Error("企业上下文不匹配");
    const communication = String(body?.communication || "").trim();
    if (!communication) throw new Error("请输入客户本轮沟通内容");
    if (communication.length > MAXIMUM_COMMUNICATION_CHARACTERS) throw new Error("本次沟通内容过长，请保留最近一轮关键原话（最多 4000 字）");
    return NextResponse.json({ analysis: await analyzeCustomer({ enterpriseId: identity.enterpriseId, businessPackId: String(body?.businessPackId || ""), customerId: String(body?.customerId || ""), communication }) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "分析失败" }, { status: 400 });
  }
}
