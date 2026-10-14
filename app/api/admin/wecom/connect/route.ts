import { NextRequest, NextResponse } from "next/server";
import { AuthenticationRequiredError, requirePlatformImpersonationIdentity } from "@/lib/auth-mode";
import { getPreAuthCode, setTestAuthorizationSession } from "@/lib/wecom/provider-client";
import { prisma } from "@/lib/prisma";
import { thirdPartyConfiguration } from "@/lib/wecom/configuration";
import { createWecomBrowserState, createWecomTestInstallState, WECOM_INSTALL_STATE_COOKIE } from "@/lib/wecom/browser-state";
import { createWecomTenantBindingIntent } from "@/lib/wecom/tenant-binding-intent";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const identity = await requirePlatformImpersonationIdentity();
    const { suiteId, appOrigin } = thirdPartyConfiguration();
    const authType = request.nextUrl.searchParams.get("auth_type");
    if (authType !== null && authType !== "0" && authType !== "1") throw new Error("WECOM_AUTH_TYPE_INVALID");
    const testInstall = authType === "1";
    let state: string;
    if (testInstall) {
      // The callback cookie must return to the host that issued it.
      if (request.nextUrl.origin !== new URL(appOrigin).origin
        || (process.env.NODE_ENV === "production" && new URL(appOrigin).protocol !== "https:")) {
        throw new Error("WECOM_INSTALL_ORIGIN_MISMATCH");
      }
      const authorizations = await prisma.wecomAuthorization.findMany({
        where: { suiteId, enterpriseId: identity.enterpriseId, authorizationStatus: "active", cancelledAt: null },
        select: { corpId: true }, take: 2
      });
      if (authorizations.length !== 1) throw new Error("WECOM_TEST_REAUTH_TARGET_REQUIRED");
      state = createWecomTestInstallState({ suiteId, corpId: authorizations[0].corpId });
    } else {
      state = createWecomBrowserState("tenant_install");
    }
    const preAuthCode = await getPreAuthCode();
    if (testInstall) await setTestAuthorizationSession(preAuthCode);
    await createWecomTenantBindingIntent({ state, ...identity });
    const target = new URL("https://open.work.weixin.qq.com/3rdapp/install");
    target.searchParams.set("suite_id", suiteId);
    target.searchParams.set("pre_auth_code", preAuthCode);
    target.searchParams.set("redirect_uri", `${appOrigin}/api/wecom/install/callback`);
    target.searchParams.set("state", state);
    const response = NextResponse.redirect(target, 302);
    response.cookies.set(WECOM_INSTALL_STATE_COOKIE, state, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 600,
      path: "/api/wecom/install/callback"
    });
    return response;
  } catch (error) {
    if (error instanceof AuthenticationRequiredError) {
      return NextResponse.json({ error: "请由平台管理员进入目标企业后发起连接" }, { status: 401 });
    }
    return NextResponse.json({ error: "企业微信连接暂时不可用" }, { status: 503 });
  }
}
