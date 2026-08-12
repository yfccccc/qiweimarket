import { NextResponse } from "next/server";
import { requireApplicationIdentity } from "@/lib/auth-mode";
import { prisma } from "@/lib/prisma";
import { assertCustomerFacingContent } from "@/lib/internal-metadata-guard";

export async function POST(request: Request) {
  const identity = await requireApplicationIdentity();
  const body = await request.json().catch(() => null);
  const content = String(body?.content || "").trim();
  const businessPackId = String(body?.businessPackId || "");
  const customerId = String(body?.customerId || "");
  if (!content || !businessPackId || !customerId) return NextResponse.json({ error: "草稿上下文不完整" }, { status: 400 });
  if (body?.enterpriseId && body.enterpriseId !== identity.enterpriseId) return NextResponse.json({ error: "企业上下文不匹配" }, { status: 400 });
  const customer = await prisma.customer.findFirst({ where: { id: customerId, enterpriseId: identity.enterpriseId, businessPackId } });
  if (!customer) return NextResponse.json({ error: "客户不存在或不属于当前 BusinessPack" }, { status: 400 });
  assertCustomerFacingContent(content, { businessPackId, customerId }, "enterprise WeChat draft");
  return NextResponse.json({ status: "DRAFT_READY_FOR_MANUAL_USE", enterpriseId: identity.enterpriseId, businessPackId, customerId: customer.id, content, automaticSendEnabled: false, remoteCallMade: false });
}
