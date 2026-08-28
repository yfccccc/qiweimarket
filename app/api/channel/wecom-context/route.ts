import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApplicationIdentity } from "@/lib/auth-mode";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const identity = await requireApplicationIdentity();
  const url = new URL(request.url);
  const customerId = url.searchParams.get("customerId") || "";
  const externalUserId = url.searchParams.get("externalUserId") || "";
  const chatId = url.searchParams.get("chatId") || "";
  const customer = externalUserId
    ? await prisma.customer.findFirst({ where: { enterpriseId: identity.enterpriseId, wecomExternalUserId: externalUserId } })
    : customerId
      ? await prisma.customer.findFirst({ where: { id: customerId, enterpriseId: identity.enterpriseId } })
      : null;
  return NextResponse.json({ mode: externalUserId || chatId ? "WECOM_CONTEXT_DETECTED" : "WECOM_BROWSER_DEMO_MODE", enterpriseId: identity.enterpriseId, customerId: customer?.id || "", customerName: customer?.name || "", externalUserIdPresent: Boolean(externalUserId), chatIdPresent: Boolean(chatId), automaticSendEnabled: false });
}
