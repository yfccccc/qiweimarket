import { NextRequest, NextResponse } from "next/server";
import { ADMIN_PHONE_COOKIE, claimAdminPhoneOAuth, type AdminVerification } from "@/lib/wecom/admin-verification-session";
import { adminPhoneOrigin, ADMIN_PHONE_PAGE, assertAdminPhoneSponsor } from "@/lib/wecom/admin-phone-verification";
import { verifyInstalledAdministrator } from "@/lib/wecom/installed-recovery";
import { verificationErrorCode } from "@/lib/wecom/admin-verification-http";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) {
  let item: AdminVerification | undefined;
  let failed = false;
  try {
    const params = request.nextUrl.searchParams;
    if (params.getAll("state").length !== 1 || params.getAll("code").length !== 1) throw new Error("INVALID_CALLBACK");
    item = claimAdminPhoneOAuth(params.get("state")!, request.cookies.get(ADMIN_PHONE_COOKIE)?.value || "", params.get("code")!);
    await assertAdminPhoneSponsor(item);
    await verifyInstalledAdministrator(item, params.get("code")!);
    // Revocation/expiry during the official network calls must also reject proof.
    await assertAdminPhoneSponsor(item);
  } catch (error) {
    failed = true;
    if (item) { item.phase = "failed"; item.failure = `管理员身份未通过：${verificationErrorCode(error)}`; }
  }
  // Remove OAuth code/state from the visible URL. Never grant a platform session.
  return NextResponse.redirect(new URL(`${ADMIN_PHONE_PAGE}${failed ? "?result=failed" : ""}`, adminPhoneOrigin()), {
    status: 303, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" }
  });
}
