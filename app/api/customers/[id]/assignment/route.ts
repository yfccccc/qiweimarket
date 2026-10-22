import { NextResponse } from "next/server";
import { requireApplicationIdentity } from "@/lib/auth-mode";
import { assignCustomer, readCustomerAssignment } from "@/lib/customer-handover";
import { salesError } from "@/lib/sales/api-error";
export const dynamic = "force-dynamic";
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const identity = await requireApplicationIdentity();
    const { id } = await context.params;
    const page = Math.max(1, Math.min(100000, Math.floor(Number(new URL(request.url).searchParams.get("page")) || 1)));
    return NextResponse.json(await readCustomerAssignment(identity, id, page), { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return salesError(error); }
}
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const identity = await requireApplicationIdentity();
    const { id } = await context.params;
    return NextResponse.json(await assignCustomer(identity, id, await request.json()), { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return salesError(error); }
}
