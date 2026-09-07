import { NextResponse } from "next/server";
import { requireApplicationIdentity } from "@/lib/auth-mode";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const FIELD_LIMIT = 2_000;

function noStore(response: NextResponse) {
  response.headers.set("Cache-Control", "no-store, max-age=0");
  return response;
}

function field(value: unknown) {
  return typeof value === "string" ? value.trim().slice(0, FIELD_LIMIT) : null;
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const identity = await requireApplicationIdentity();
  const { id } = await context.params;
  if (!id || id.length > 128) {
    return noStore(NextResponse.json({ error: "客户标识无效" }, { status: 400 }));
  }
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return noStore(NextResponse.json({ error: "请求内容无效" }, { status: 400 }));
  }
  const facts = field(body.facts);
  const needs = field(body.needs);
  const risk = field(body.risk);
  const commitments = field(body.commitments);
  if ([facts, needs, risk, commitments].some(value => value === null)) {
    return noStore(NextResponse.json({ error: "客户情况内容格式无效" }, { status: 400 }));
  }
  const updated = await prisma.customer.updateMany({
    where: { id, enterpriseId: identity.enterpriseId },
    data: {
      lastCommunication: facts ?? "",
      coreNeed: needs ?? "",
      risk: risk ?? "",
      nextAction: commitments ?? ""
    }
  });
  if (updated.count !== 1) {
    return noStore(NextResponse.json({ error: "客户不存在或不属于当前企业" }, { status: 404 }));
  }
  const customer = await prisma.customer.findFirst({
    where: { id, enterpriseId: identity.enterpriseId },
    select: {
      id: true,
      businessPackId: true,
      lastCommunication: true,
      coreNeed: true,
      risk: true,
      nextAction: true
    }
  });
  if (!customer) {
    return noStore(NextResponse.json({ error: "客户保存后读取失败" }, { status: 500 }));
  }
  return noStore(NextResponse.json({ customer }));
}
