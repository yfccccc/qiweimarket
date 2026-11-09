import { requireAdminIdentity } from "@/lib/auth-mode";
import { reportFilters } from "@/lib/customer-report-contract";
import { exportFollowupResponse } from "@/lib/followup-export";
import { salesError } from "@/lib/sales/api-error";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try { return await exportFollowupResponse(await requireAdminIdentity(), reportFilters(new URL(request.url).searchParams)); }
  catch (error) { return salesError(error); }
}
