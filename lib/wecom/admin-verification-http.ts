import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { requirePlatformImpersonationIdentity } from "@/lib/auth-mode";
import { MARKETCLAW_SESSION_COOKIE } from "@/lib/auth/session";
import { thirdPartyConfiguration } from "@/lib/wecom/configuration";
import { ADMIN_VERIFICATION_COOKIE, readAdminVerification } from "@/lib/wecom/admin-verification-session";

export const ADMIN_VERIFICATION_PAGE = "/admin/wecom-identity";
export async function verificationContext(request: NextRequest) {
  const actor = await requirePlatformImpersonationIdentity();
  const session = request.cookies.get(MARKETCLAW_SESSION_COOKIE)?.value || "";
  if (!session) throw new Error("ADMIN_VERIFICATION_INVALID");
  const { appOrigin } = thirdPartyConfiguration();
  if (process.env.NODE_ENV === "production" && new URL(appOrigin).protocol !== "https:") throw new Error("ADMIN_VERIFICATION_UNAVAILABLE");
  return { actor, session, appOrigin };
}
export function verificationItem(request: NextRequest, context: Awaited<ReturnType<typeof verificationContext>>) {
  return readAdminVerification(request.cookies.get(ADMIN_VERIFICATION_COOKIE)?.value || "",
    context.session, context.actor.enterpriseId);
}
export function verificationRedirect(appOrigin: string, failed = false) {
  const response = NextResponse.redirect(new URL(`${ADMIN_VERIFICATION_PAGE}${failed ? "?result=failed" : ""}`, appOrigin), 303);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
export function verificationErrorCode(error: unknown) {
  const candidate = error && typeof error === "object" && "code" in error ? String(error.code) : error instanceof Error ? error.message : "";
  return /^(?:ADMIN_(?:VERIFICATION|RECOVERY)_[A-Z_]+|RECOVERY_[A-Z_]+|WECOM_\d+|HTTP_\d{3}|SUITE_(?:ID_MISMATCH|TICKET_MISSING|TICKET_EXPIRED|TOKEN_MISSING)|IDENTITY_(?:AMBIGUOUS|INCOMPLETE|TYPE_UNSUPPORTED)|CORP_ID_MISMATCH|AGENT_ID_(?:MISSING|AMBIGUOUS)|APPLICATION_ADMIN_REQUIRED|ADMIN_AUTHORIZATION_REQUIRED|ADMIN_LIST_INVALID|INVALID_RESPONSE|INVALID_CALLBACK|ORIGIN_MISMATCH|CONFIRMATION_REQUIRED)$/.test(candidate)
    ? candidate : "ADMIN_VERIFICATION_UNAVAILABLE";
}
export function verificationFailure(error?: unknown) {
  const requestId = randomUUID(); const code = verificationErrorCode(error);
  console.warn("wecom_admin_verification", { requestId, code });
  return NextResponse.json({ status: "ADMIN_VERIFICATION_NOT_COMPLETED", code, requestId }, { status: 403,
    headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
