import { NextRequest, NextResponse } from "next/server";
import { ADMIN_VERIFICATION_COOKIE, createAdminVerification, createAdminPhoneVerification } from "@/lib/wecom/admin-verification-session";
import { verifyMarketClawSession } from "@/lib/auth/session";
import { installedRecoveryTarget } from "@/lib/wecom/installed-recovery";
import { verificationContext, verificationFailure, verificationRedirect } from "@/lib/wecom/admin-verification-http";
export const dynamic = "force-dynamic";
export async function POST(request: NextRequest) {
  try {
    const context = await verificationContext(request);
    if (request.headers.get("origin") !== context.appOrigin) throw new Error("ORIGIN_MISMATCH");
    const form = await request.formData();
    if (form.getAll("mode").length > 1 || (form.has("mode") && form.get("mode") !== "phone")) throw new Error("ADMIN_VERIFICATION_INVALID");
    const target = await installedRecoveryTarget(context.actor);
    if (form.get("mode") === "phone") {
      const session = await verifyMarketClawSession(context.session);
      if (!session || session.subject !== "platform_impersonation") throw new Error("ADMIN_VERIFICATION_INVALID");
      const item = createAdminPhoneVerification(target, context.session, {
        identityId: context.actor.identityId, platformAdminId: context.actor.platformAdminId,
        impersonationId: context.actor.impersonationId, impersonationStartedAt: context.actor.impersonationStartedAt.getTime(),
        authVersion: session.authVersion ?? 0, sessionExpiresAt: session.expiresAt
      });
      const response = verificationRedirect(context.appOrigin);
      response.cookies.set(ADMIN_VERIFICATION_COOKIE, item.id, { httpOnly: true, secure: process.env.NODE_ENV === "production",
        sameSite: "lax", maxAge: Math.max(0, Math.floor((item.expiresAt - Date.now()) / 1000)), path: "/" });
      return response;
    }
    const state = createAdminVerification(target, context.session);
    const url = new URL("https://open.weixin.qq.com/connect/oauth2/authorize");
    url.searchParams.set("appid", target.suiteId);
    url.searchParams.set("redirect_uri", `${context.appOrigin}/api/wecom/admin-identity/callback`);
    url.searchParams.set("response_type", "code"); url.searchParams.set("scope", "snsapi_base");
    url.searchParams.set("state", state); url.hash = "wechat_redirect";
    const response = NextResponse.redirect(url, 303);
    response.cookies.set(ADMIN_VERIFICATION_COOKIE, state, { httpOnly: true, secure: process.env.NODE_ENV === "production",
      sameSite: "lax", maxAge: 300, path: "/" });
    response.headers.set("Cache-Control", "no-store"); response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  } catch (error) { return verificationFailure(error); }
}
