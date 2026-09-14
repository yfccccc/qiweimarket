import { NextRequest, NextResponse } from "next/server";
import { thirdPartyConfiguration } from "@/lib/wecom/configuration";
import { verifyWecomBrowserState, WECOM_INSTALL_STATE_COOKIE } from "@/lib/wecom/browser-state";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { appOrigin } = thirdPartyConfiguration();
  const authCode = request.nextUrl.searchParams.get("auth_code") || "";
  const state = request.nextUrl.searchParams.get("state") || "";
  const cookieState = request.cookies.get(WECOM_INSTALL_STATE_COOKIE)?.value || "";
  if (!authCode || state !== cookieState || !verifyWecomBrowserState(state, "install")) {
    return NextResponse.redirect(`${appOrigin}/wecom/status?code=INVALID_INSTALL`, 302);
  }
  const response = NextResponse.redirect(`${appOrigin}/wecom/status?code=INSTALL_ACCEPTED`, 302);
  response.cookies.delete(WECOM_INSTALL_STATE_COOKIE);
  return response;
}
