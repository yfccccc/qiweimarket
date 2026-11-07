import { NextRequest, NextResponse } from "next/server";
import { ADMIN_VERIFICATION_COOKIE, createAdminVerification } from "@/lib/wecom/admin-verification-session";
import { installedRecoveryTarget } from "@/lib/wecom/installed-recovery";
import { verificationContext, verificationFailure } from "@/lib/wecom/admin-verification-http";
export const dynamic = "force-dynamic";
export async function POST(request: NextRequest) {
  try {
    const context = await verificationContext(request);
    if (request.headers.get("origin") !== context.appOrigin) throw new Error("ORIGIN_MISMATCH");
    const target = await installedRecoveryTarget(context.actor);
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
