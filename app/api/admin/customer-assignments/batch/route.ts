import { NextResponse } from "next/server";
import { requireApplicationIdentity } from "@/lib/auth-mode";
import { BatchHandoverConflict, commitBatchHandover, listBatchCustomers, previewBatchHandover } from "@/lib/customer-batch-handover";
import { SalesFlowError, salesError } from "@/lib/sales/api-error";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  try {
    const actor = await requireApplicationIdentity();
    return NextResponse.json(await listBatchCustomers(actor, new URL(request.url).searchParams), { headers });
  } catch (error) {
    return salesError(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireApplicationIdentity();
    if (actor.role !== "admin") throw new SalesFlowError("MEMBER_FORBIDDEN", 403, "仅企业管理员可批量分配客户");
    const input = await request.json().catch(() => null);
    if (input?.action === "preview") return NextResponse.json(await previewBatchHandover(actor, input), { headers });
    if (input?.action === "commit") return NextResponse.json(await commitBatchHandover(actor, input.token), { headers });
    throw new SalesFlowError("INVALID_INPUT", 400, "请选择预览或确认交接");
  } catch (error) {
    if (error instanceof BatchHandoverConflict) {
      return NextResponse.json({ code: error.code, error: error.message, customers: error.customers }, { status: error.status, headers });
    }
    return salesError(error);
  }
}
