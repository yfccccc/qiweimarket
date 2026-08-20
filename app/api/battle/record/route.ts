import { NextResponse } from "next/server";
import { saveBattleRecord } from "@/lib/battle-store";
import { requireApplicationIdentity } from "@/lib/auth-mode";

export async function POST(request: Request) {
  try {
    const identity = await requireApplicationIdentity();
    const body = await request.json();
    if (body.enterpriseId && body.enterpriseId !== identity.enterpriseId) throw new Error("企业上下文不匹配");
    const record = await saveBattleRecord({ enterpriseId: identity.enterpriseId, businessPackId: String(body.businessPackId || ""), customerId: String(body.customerId || ""), operator: identity.userName, originalCommunication: String(body.originalCommunication || ""), finalReply: String(body.finalReply || ""), arsenalIds: Array.isArray(body.arsenalIds) ? body.arsenalIds.map(String) : [], actionTaken: String(body.actionTaken || "已复制回复并确认资料"), nextAction: String(body.nextAction || ""), followUpAt: String(body.followUpAt || "") });
    return NextResponse.json({ record });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "保存失败" }, { status: 400 });
  }
}
