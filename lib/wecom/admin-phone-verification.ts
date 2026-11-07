import { prisma } from "@/lib/prisma";
import { enterpriseIsUsable } from "@/lib/platform/enterprise-lifecycle-contract";
import { thirdPartyConfiguration } from "@/lib/wecom/configuration";
import type { AdminVerification } from "@/lib/wecom/admin-verification-session";

export const ADMIN_PHONE_PAGE = "/wecom/admin-identity";
export const ADMIN_PHONE_CALLBACK = "/api/wecom/admin-identity/mobile/callback";
export function adminPhoneOrigin() {
  const { appOrigin } = thirdPartyConfiguration();
  if (process.env.NODE_ENV === "production" && new URL(appOrigin).protocol !== "https:") throw new Error("ADMIN_VERIFICATION_UNAVAILABLE");
  return appOrigin;
}
export function adminPhoneOAuthUrl(item: AdminVerification) {
  const url = new URL("https://open.weixin.qq.com/connect/oauth2/authorize");
  url.searchParams.set("appid", item.target.suiteId);
  url.searchParams.set("redirect_uri", `${adminPhoneOrigin()}${ADMIN_PHONE_CALLBACK}`);
  url.searchParams.set("response_type", "code"); url.searchParams.set("scope", "snsapi_base");
  url.searchParams.set("state", item.id); url.hash = "wechat_redirect";
  return url.toString();
}
export async function assertAdminPhoneSponsor(item: AdminVerification) {
  const sponsor = item.phone?.sponsor;
  if (!sponsor || sponsor.sessionExpiresAt <= Date.now() || item.expiresAt <= Date.now()) throw new Error("ADMIN_VERIFICATION_EXPIRED");
  const admin = await prisma.platformAdmin.findFirst({ where: { id: sponsor.platformAdminId, enabled: true,
    identity: { id: sponsor.identityId, enabled: true, mustChangePassword: false, authVersion: sponsor.authVersion } }, select: { id: true } });
  const session = await prisma.platformImpersonationSession.findFirst({ where: {
    id: sponsor.impersonationId, platformAdminId: sponsor.platformAdminId,
    enterpriseId: item.target.enterpriseId, endedAt: null
  }, select: { startedAt: true, enterprise: { select: { enterpriseStatus: true } } } });
  if (!admin || !session || session.startedAt.getTime() !== sponsor.impersonationStartedAt
    || !enterpriseIsUsable(session.enterprise.enterpriseStatus)) throw new Error("ADMIN_VERIFICATION_SPONSOR_REVOKED");
}
