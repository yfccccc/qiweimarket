import { NextRequest } from "next/server";
import { ADMIN_VERIFICATION_COOKIE, claimAdminOAuth, type AdminVerification } from "@/lib/wecom/admin-verification-session";
import { verifyInstalledAdministrator } from "@/lib/wecom/installed-recovery";
import { verificationContext, verificationFailure, verificationRedirect, verificationErrorCode } from "@/lib/wecom/admin-verification-http";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) {
  let item: AdminVerification | undefined;
  let appOrigin: string | undefined;
  try {
    const context = await verificationContext(request); appOrigin = context.appOrigin;
    const params = request.nextUrl.searchParams;
    if (params.getAll("state").length !== 1 || params.getAll("code").length !== 1) throw new Error("INVALID_CALLBACK");
    item = claimAdminOAuth(params.get("state")!, request.cookies.get(ADMIN_VERIFICATION_COOKIE)?.value || "",
      context.session, context.actor.enterpriseId, params.get("code")!);
    await verifyInstalledAdministrator(item!, params.get("code")!);
    return verificationRedirect(appOrigin);
  } catch (error) {
    if (item) { item.phase = "failed"; item.failure = `管理员身份未通过：${verificationErrorCode(error)}`; }
    return appOrigin ? verificationRedirect(appOrigin, true) : verificationFailure(error);
  }
}
