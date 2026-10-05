import { NextResponse } from "next/server";
import { requireApplicationIdentity } from "@/lib/auth-mode";
import { readConversations } from "@/lib/conversation-center";
import { salesError } from "@/lib/sales/api-error";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const identity = await requireApplicationIdentity();
    return NextResponse.json({ conversations: await readConversations(identity) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return salesError(error); }
}
