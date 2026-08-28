import { NextResponse } from "next/server";
import { requireApplicationIdentity } from "@/lib/auth-mode";
import { resolveOrCreateDefaultBusinessPackId } from "@/lib/battle-store";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function text(value: unknown, maximum: number) {
  return typeof value === "string" ? value.trim().slice(0, maximum) : "";
}

export async function POST(request: Request) {
  const identity = await requireApplicationIdentity();
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "请求内容无效" }, { status: 400 });
  const name = text(body.name, 120);
  const contact = text(body.contact, 120);
  const currentConcern = text(body.currentConcern, 1_000);
  const wecomExternalUserId = text(body.wecomExternalUserId, 128);
  if (!name) return NextResponse.json({ error: "请填写客户名称" }, { status: 400 });
  if (wecomExternalUserId && !/^[A-Za-z0-9_@.-]+$/.test(wecomExternalUserId)) {
    return NextResponse.json({ error: "当前企微客户上下文无效" }, { status: 400 });
  }
  const businessPackId = await resolveOrCreateDefaultBusinessPackId(identity.enterpriseId);
  const customer = await prisma.customer.create({
    data: {
      enterpriseId: identity.enterpriseId,
      businessPackId,
      wecomExternalUserId: wecomExternalUserId || null,
      name,
      contact: contact || "联系人待补充",
      stage: "new",
      coreNeed: currentConcern || "核心需求待确认",
      obstacle: "主要障碍待确认",
      stakeholderRead: "关键人物待确认",
      lastCommunication: currentConcern,
      risk: "风险待确认",
      opportunity: "机会待确认",
      nextAction: "完成第一次客户沟通判断"
    },
    select: { id: true, businessPackId: true }
  });
  return NextResponse.json({ customer }, { status: 201 });
}
