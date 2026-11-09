import { NextResponse } from "next/server";
import { requireApplicationIdentity } from "@/lib/auth-mode";
import { createManualFollowup, parseManualFollowupInput } from "@/lib/customer-operations";
import { salesError, SalesFlowError } from "@/lib/sales/api-error";
import { readFollowupReport } from "@/lib/followup-report";
import { reportFilters } from "@/lib/customer-report-contract";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const identity = await requireApplicationIdentity();
    const { id } = await context.params;
    return NextResponse.json(await readFollowupReport(identity, reportFilters(new URL(request.url).searchParams), id), { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return salesError(error); }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const identity = await requireApplicationIdentity();
    const { id } = await context.params;
    if (!id || id.length > 128) throw new SalesFlowError("INVALID_INPUT", 400, "客户标识无效");
    const body = await request.json().catch(() => null);
    const result = await createManualFollowup(identity, id, parseManualFollowupInput(body));
    return NextResponse.json(result, { status: 201, headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) {
    return salesError(error);
  }
}
