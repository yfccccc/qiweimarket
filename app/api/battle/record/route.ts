import { NextResponse } from "next/server";
import { saveBattleRecord } from "@/lib/battle-store";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const record = await saveBattleRecord({
      customerId: String(body.customerId || ""),
      operator: "本地销售",
      originalCommunication: String(body.originalCommunication || ""),
      finalReply: String(body.finalReply || ""),
      arsenalIds: Array.isArray(body.arsenalIds) ? body.arsenalIds.map(String) : [],
      actionTaken: String(body.actionTaken || "已复制回复并确认资料"),
      nextAction: String(body.nextAction || ""),
      followUpAt: String(body.followUpAt || "")
    });
    return NextResponse.json({ record });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "保存失败" }, { status: 400 });
  }
}
