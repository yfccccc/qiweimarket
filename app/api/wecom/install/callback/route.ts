import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { thirdPartyConfiguration } from "@/lib/wecom/configuration";
import { verifyWecomBrowserState, WECOM_INSTALL_STATE_COOKIE } from "@/lib/wecom/browser-state";
import { installAuthorization, logWecomAuthorizationFailure, wecomAuthorizationRequiresReauthorization } from "@/lib/wecom/authorization-service";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { appOrigin } = thirdPartyConfiguration();
  const authCode = request.nextUrl.searchParams.get("auth_code") || "";
  const state = request.nextUrl.searchParams.get("state") || "";
  const cookieState = request.cookies.get(WECOM_INSTALL_STATE_COOKIE)?.value || "";
  if (!authCode || state !== cookieState || !verifyWecomBrowserState(state, "install")) {
    return NextResponse.redirect(`${appOrigin}/wecom/status?code=INVALID_INSTALL`, 302);
  }
  let status = "AUTHORIZED";
  try {
    await installAuthorization(authCode);
  } catch (error) {
    status = wecomAuthorizationRequiresReauthorization(error) ? "REAUTHORIZE_REQUIRED" : "INSTALL_FAILED";
    logWecomAuthorizationFailure({ correlationId: randomUUID(), route: "install_callback", operation: "install_authorization", instructionType: "browser_install", error });
  }
  const response = NextResponse.redirect(`${appOrigin}/wecom/status?code=${status}`, 302);
  response.cookies.delete(WECOM_INSTALL_STATE_COOKIE);
  return response;
}
