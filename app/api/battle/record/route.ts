import { NextResponse } from "next/server";
import { saveBattleRecord, updateBattleRecord } from "@/lib/battle-store";
import { requireApplicationIdentity } from "@/lib/auth-mode";

export async function POST(request: Request) {
  try {
    const identity = await requireApplicationIdentity();
    const body = await request.json();
    if (body.enterpriseId && body.enterpriseId !== identity.enterpriseId) throw new Error("企业上下文不匹配");
    const record = await saveBattleRecord({ enterpriseId: identity.enterpriseId, businessPackId: String(body.businessPackId || ""), customerId: String(body.customerId || ""), operator: identity.userName, operatorUserId: identity.userId, originalCommunication: String(body.originalCommunication || ""), finalReply: String(body.finalReply || ""), arsenalIds: Array.isArray(body.arsenalIds) ? body.arsenalIds.map(String) : [], actionTaken: String(body.actionTaken || "已复制回复并确认资料"), nextAction: String(body.nextAction || ""), followUpAt: String(body.followUpAt || "") });
    return NextResponse.json({ record });
  } catch (error) {
    const message = error instanceof Error ? error.message : "保存失败";
    const status = (error as { code?: string })?.code === "P2025" || /企业上下文不匹配|不存在或不可访问|不属于当前 BusinessPack|客户不存在|记录不存在/.test(message) ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function PATCH(request: Request) {
  try {
    const identity = await requireApplicationIdentity();
    const body = await request.json();
    if (body.enterpriseId && body.enterpriseId !== identity.enterpriseId) throw new Error("企业上下文不匹配");
    const status = body.status === "已复制回复" ? "已复制回复" : body.status === "已复制资料" ? "已复制资料" : "已生成建议";
    const record = await updateBattleRecord({
      enterpriseId: identity.enterpriseId,
      businessPackId: String(body.businessPackId || ""),
      customerId: String(body.customerId || ""),
      recordId: String(body.recordId || ""),
      finalReply: String(body.finalReply || ""),
      status,
      arsenalId: String(body.arsenalId || "")
    });
    return NextResponse.json({ record });
  } catch (error) {
    const message = error instanceof Error ? error.message : "更新失败";
    const status = (error as { code?: string })?.code === "P2025" || /企业上下文不匹配|不存在或不可访问|不属于当前 BusinessPack|客户不存在|记录不存在|资料不存在/.test(message) ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
