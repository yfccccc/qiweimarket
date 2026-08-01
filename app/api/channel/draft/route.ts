import { NextResponse } from "next/server";
import { requireApplicationIdentity } from "@/lib/auth-mode";

export async function POST(request: Request) {
  const identity = await requireApplicationIdentity();
  const body = await request.json().catch(() => null);
  const content = String(body?.content || "").trim();
  if (!content || !body?.businessPackId || !body?.customerId) return NextResponse.json({ error: "草稿上下文不完整" }, { status: 400 });
  return NextResponse.json({ status: "DRAFT_READY_FOR_MANUAL_USE", enterpriseId: identity.enterpriseId, businessPackId: String(body.businessPackId), customerId: String(body.customerId), content, automaticSendEnabled: false, remoteCallMade: false });
}
