import { AuthenticationRequiredError, requireApplicationIdentity, requireAdminIdentity } from "@/lib/auth-mode";
import { reportFilters } from "@/lib/customer-report-contract";
import { exportFollowupResponse } from "@/lib/followup-export";
import { salesError } from "@/lib/sales/api-error";
export const dynamic = "force-dynamic";
async function exportIdentity() {
  try { return await requireApplicationIdentity(); }
  catch (error) { if (!(error instanceof AuthenticationRequiredError)) throw error; return requireAdminIdentity(); }
}
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try { return await exportFollowupResponse(await exportIdentity(), reportFilters(new URL(request.url).searchParams), (await context.params).id); }
  catch (error) { return salesError(error); }
}
