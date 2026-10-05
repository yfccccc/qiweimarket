import { NextResponse } from "next/server";
import { requireApplicationIdentity } from "@/lib/auth-mode";
import { salesError, SalesFlowError } from "@/lib/sales/api-error";
import { beginCurrentConversationSend, completeCurrentConversationSend } from "@/lib/sales/current-conversation-send";
import { salesRequest } from "@/lib/sales/request";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const actor = await requireApplicationIdentity();
    const body = await salesRequest(request);
    if (body?.action === "begin") return NextResponse.json(await beginCurrentConversationSend(actor, body), { headers: { "Cache-Control": "no-store" } });
    if (body?.action === "complete") return NextResponse.json(await completeCurrentConversationSend(actor, body), { headers: { "Cache-Control": "no-store" } });
    throw new SalesFlowError("INVALID_INPUT", 400, "请求无效");
  } catch (error) { return salesError(error); }
}
