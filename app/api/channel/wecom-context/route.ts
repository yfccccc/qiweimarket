import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApplicationIdentity } from "@/lib/auth-mode";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const identity = await requireApplicationIdentity();
  const url = new URL(request.url);
  const customerId = url.searchParams.get("customerId") || "";
  const customer = customerId ? await prisma.customer.findFirst({ where: { id: customerId, enterpriseId: identity.enterpriseId } }) : null;
  return NextResponse.json({ mode: "MANUAL_CUSTOMER_SELECTION", customerId: customer?.id || "", customerName: customer?.name || "", automaticSendEnabled: false });
}

export async function POST(request: Request) {
  const identity = await requireApplicationIdentity();
  const body = await request.json().catch(() => null) as { externalUserId?: unknown } | null;
  const externalUserId = typeof body?.externalUserId === "string" ? body.externalUserId.trim().slice(0, 128) : "";
  if (!externalUserId || !/^[A-Za-z0-9_@.-]+$/.test(externalUserId)) return NextResponse.json({ error: "当前企微客户上下文无效" }, { status: 400 });
  const customer = await prisma.customer.findFirst({
    where: { enterpriseId: identity.enterpriseId, wecomExternalUserId: externalUserId },
    select: { id: true, name: true }
  });
  return NextResponse.json({ mode: customer ? "WECOM_CUSTOMER_MATCHED" : "WECOM_CUSTOMER_UNMATCHED", customerId: customer?.id || "", customerName: customer?.name || "", externalUserId, automaticSendEnabled: false });
}
