import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApplicationIdentity } from "@/lib/auth-mode";
import { externalCustomerContext } from "@/lib/sales/customer-context";
import { salesError, SalesFlowError } from "@/lib/sales/api-error";
import { salesRequest } from "@/lib/sales/request";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const identity = await requireApplicationIdentity();
    const customerId = new URL(request.url).searchParams.get("customerId");
    const customer = customerId ? await prisma.customer.findFirst({
      where: { id: customerId, enterpriseId: identity.enterpriseId, businessPack: { enabled: true } },
      select: { id: true, name: true }
    }) : null;
    return NextResponse.json({ mode: "MANUAL_CUSTOMER_SELECTION", customerId: customer?.id || "", customerName: customer?.name || "", automaticSendEnabled: false }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return salesError(error, "manual_customer_list"); }
}

export async function POST(request: Request) {
  try {
    const identity = await requireApplicationIdentity();
    const body = await salesRequest(request);
    if (typeof body?.externalUserId !== "string") throw new SalesFlowError("INVALID_INPUT", 400, "当前企微客户上下文无效");
    const context = await externalCustomerContext(identity, body.externalUserId);
    return NextResponse.json({
      mode: context.customerId ? "WECOM_CUSTOMER_MATCHED" : "WECOM_CUSTOMER_UNMATCHED",
      customerId: context.customerId, customerName: context.customerId ? context.customerName : "",
      externalUserId: context.externalUserId, automaticSendEnabled: false
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return salesError(error, "customer_context"); }
}
