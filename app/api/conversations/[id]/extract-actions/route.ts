import { NextResponse } from "next/server";
import { requireApplicationIdentity } from "@/lib/auth-mode";
import { conversationWriteInput, extractConversationActions } from "@/lib/conversation-center";
import { salesError } from "@/lib/sales/api-error";
import { salesRequest } from "@/lib/sales/request";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const identity = await requireApplicationIdentity();
    if (request.body) conversationWriteInput(await salesRequest(request), []);
    const { id } = await context.params;
    return NextResponse.json(await extractConversationActions(identity, id));
  } catch (error) { return salesError(error); }
}
