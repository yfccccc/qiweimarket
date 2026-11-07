import { NextRequest } from "next/server";
import { claimAdminRecovery } from "@/lib/wecom/admin-verification-session";
import { recoverInstalledAuthorization, installedRecoveryStillActive } from "@/lib/wecom/installed-recovery";
import { verificationContext, verificationItem, verificationFailure, verificationRedirect, verificationErrorCode } from "@/lib/wecom/admin-verification-http";
export const dynamic = "force-dynamic";
export async function POST(request: NextRequest) {
  try {
    const context = await verificationContext(request);
    if (request.headers.get("origin") !== context.appOrigin) throw new Error("ORIGIN_MISMATCH");
    const form = await request.formData();
    if (form.getAll("confirmation").length !== 1 || form.get("confirmation") !== "restore-installed-authorization") throw new Error("CONFIRMATION_REQUIRED");
    const item = verificationItem(request, context);
    if (claimAdminRecovery(item)) {
      try { await recoverInstalledAuthorization(item, context.actor); }
      catch (error) { item.phase = "failed"; item.failure = `恢复未完成：${verificationErrorCode(error)}。请联系平台负责人核查。`;
        return verificationRedirect(context.appOrigin, true); }
    } else if (!await installedRecoveryStillActive(item)) throw new Error("RECOVERY_ALREADY_SUPERSEDED");
    return verificationRedirect(context.appOrigin);
  } catch (error) { return verificationFailure(error); }
}
