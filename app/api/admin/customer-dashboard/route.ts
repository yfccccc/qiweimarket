import { NextResponse } from "next/server";
import { requireAdminIdentity } from "@/lib/auth-mode";
import { reportFilters } from "@/lib/customer-report-contract";
import { readCustomerDashboard } from "@/lib/customer-dashboard";
import { salesError } from "@/lib/sales/api-error";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try { return NextResponse.json(await readCustomerDashboard(await requireAdminIdentity(), reportFilters(new URL(request.url).searchParams)), { headers: { "Cache-Control": "no-store" } }); }
  catch (error) { return salesError(error); }
}
