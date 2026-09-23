import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createMarketClawSession, MARKETCLAW_SESSION_COOKIE, MARKETCLAW_SESSION_MAX_AGE_SECONDS } from "@/lib/auth/session";
import { thirdPartyConfiguration } from "@/lib/wecom/configuration";
import { getTrustedEmployeeIdentity } from "@/lib/wecom/provider-client";
import { onboardAuthorizedSalesMember } from "@/lib/wecom/employee-onboarding";
import { verifyWecomBrowserState, WECOM_OAUTH_STATE_COOKIE } from "@/lib/wecom/browser-state";

export const dynamic = "force-dynamic";

function statusRedirect(origin: string, code: string) {
  return NextResponse.redirect(`${origin}/wecom/status?code=${code}`, 302);
}

export async function GET(request: NextRequest) {
  const { suiteId, appOrigin } = thirdPartyConfiguration();
  const code = request.nextUrl.searchParams.get("code") || "";
  const state = request.nextUrl.searchParams.get("state") || "";
  const cookieState = request.cookies.get(WECOM_OAUTH_STATE_COOKIE)?.value || "";
  if (!code || state !== cookieState || !verifyWecomBrowserState(state, "oauth")) return statusRedirect(appOrigin, "INVALID_OAUTH");
  try {
    const trusted = await getTrustedEmployeeIdentity(code);
    const authorization = await prisma.wecomAuthorization.findUnique({ where: { suiteId_corpId: { suiteId, corpId: trusted.corpId } } });
    if (!authorization || authorization.authorizationStatus !== "active" || authorization.cancelledAt) return statusRedirect(appOrigin, "UNAUTHORIZED_ENTERPRISE");
    const existingBinding = await prisma.wecomEmployeeBinding.findUnique({
      where: { suiteId_corpId_wecomUserId: { suiteId, corpId: trusted.corpId, wecomUserId: trusted.userId } },
      include: { user: true }
    });
    const binding = existingBinding || await onboardAuthorizedSalesMember(suiteId, trusted.corpId, trusted.userId);
    if (!binding || binding.enterpriseId !== authorization.enterpriseId || binding.user.enterpriseId !== authorization.enterpriseId || !binding.user.enabled) {
      return statusRedirect(appOrigin, "UNBOUND_EMPLOYEE");
    }
    const finalLogin = await prisma.$transaction(async tx => {
      // Cancellation updates this row before revoking member sessions. Holding
      // the same lock makes the active check and version used for issuance atomic.
      await tx.$queryRaw`SELECT "corpId" FROM "WecomAuthorization" WHERE "suiteId" = ${suiteId} AND "corpId" = ${trusted.corpId} FOR UPDATE`;
      const current = await tx.wecomAuthorization.findUnique({ where: { suiteId_corpId: { suiteId, corpId: trusted.corpId } } });
      if (!current || current.authorizationStatus !== "active" || current.cancelledAt) return { failure: "UNAUTHORIZED_ENTERPRISE" } as const;
      const member = await tx.wecomEmployeeBinding.findUnique({
        where: { suiteId_corpId_wecomUserId: { suiteId, corpId: trusted.corpId, wecomUserId: trusted.userId } },
        include: { user: true }
      });
      if (!member || member.enterpriseId !== current.enterpriseId || member.user.enterpriseId !== current.enterpriseId || !member.user.enabled || !["admin", "sales"].includes(member.user.role)) return { failure: "UNBOUND_EMPLOYEE" } as const;
      return { session: await createMarketClawSession(member.user.email, "enterprise", Date.now(), member.user.authVersion) } as const;
    });
    if (finalLogin.failure) return statusRedirect(appOrigin, finalLogin.failure);
    const session = finalLogin.session;
    const response = NextResponse.redirect(`${appOrigin}/wecom-sidebar/customer-sandbox`, 302);
    response.cookies.set(MARKETCLAW_SESSION_COOKIE, session, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: MARKETCLAW_SESSION_MAX_AGE_SECONDS, path: "/" });
    response.cookies.delete(WECOM_OAUTH_STATE_COOKIE);
    return response;
  } catch {
    return statusRedirect(appOrigin, "OAUTH_FAILED");
  }
}
