import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { configuredSuiteId } from "@/lib/wecom/configuration";
import { decryptWecomCredential, encryptWecomCredential } from "@/lib/wecom/secret-store";
import { clearWecomProviderCaches } from "@/lib/wecom/provider-client";
import { readAdministratorProof } from "@/lib/wecom/admin-verification-provider";
import { verificationHash, type AdminVerification, type VerificationTarget } from "@/lib/wecom/admin-verification-session";

export const INSTALLED_RECOVERY_ACTION = "wecom_installed_recovery";
type Actor = { enterpriseId: string; enterpriseName: string; identityId: string; platformAdminId: string; impersonationId: string };
export async function installedRecoveryTarget(actor: Actor): Promise<VerificationTarget> {
  const suiteId = configuredSuiteId();
  if (!suiteId) throw new Error("ADMIN_VERIFICATION_UNAVAILABLE");
  const rows = await prisma.wecomAuthorization.findMany({ where: { suiteId, enterpriseId: actor.enterpriseId }, take: 2 });
  if (rows.length !== 1 || rows[0].authorizationStatus !== "cancelled" || !rows[0].cancelledAt) throw new Error("RECOVERY_TARGET_UNAVAILABLE");
  const authorization = rows[0];
  const attempt = await prisma.wecomAuthorizationAttempt.findFirst({
    where: { suiteId, corpId: authorization.corpId }, orderBy: [{ createdAt: "desc" }, { authCodeHash: "desc" }]
  });
  if (!attempt || attempt.status !== "exchanged" || !attempt.permanentCodeCiphertext || attempt.claimToken || attempt.claimExpiresAt
    || attempt.completedAt || attempt.createdAt <= authorization.cancelledAt!) throw new Error("RECOVERY_CREDENTIAL_UNAVAILABLE");
  return { enterpriseId: actor.enterpriseId, enterpriseName: actor.enterpriseName, suiteId, corpId: authorization.corpId,
    attemptHash: attempt.authCodeHash, authorizationUpdatedAt: authorization.updatedAt.toISOString(),
    credentialHash: verificationHash(attempt.permanentCodeCiphertext) };
}
async function proof(item: AdminVerification, code?: string) {
  const target = item.target;
  if (target.suiteId !== configuredSuiteId()) throw new Error("RECOVERY_TARGET_CHANGED");
  const attempt = await prisma.wecomAuthorizationAttempt.findUnique({ where: { authCodeHash: target.attemptHash } });
  if (!attempt || attempt.suiteId !== target.suiteId || attempt.corpId !== target.corpId
    || attempt.status !== "exchanged" || attempt.claimToken || attempt.claimExpiresAt || attempt.completedAt || !attempt.permanentCodeCiphertext
    || verificationHash(attempt.permanentCodeCiphertext) !== target.credentialHash) throw new Error("RECOVERY_CREDENTIAL_CHANGED");
  return readAdministratorProof({ suiteId: target.suiteId, corpId: target.corpId,
    permanentCode: decryptWecomCredential(attempt.permanentCodeCiphertext), code,
    userId: code ? undefined : item.userId, agentId: item.agentId });
}
export async function verifyInstalledAdministrator(item: AdminVerification, code: string) {
  if (item.phase !== "checking") throw new Error("ADMIN_VERIFICATION_INVALID");
  const verified = await proof(item, code);
  if (item.expiresAt <= Date.now()) throw new Error("ADMIN_VERIFICATION_EXPIRED");
  item.userId = verified.userId; item.agentId = verified.agentId; item.verifiedAt = verified.checkedAt; item.phase = "verified";
}
export async function installedRecoveryStillActive(item: AdminVerification) {
  if (item.phase !== "completed" || !item.confirmedAt) return false;
  const authorization = await prisma.wecomAuthorization.findUnique({ where: {
    suiteId_corpId: { suiteId: item.target.suiteId, corpId: item.target.corpId }
  } });
  return !!authorization && authorization.enterpriseId === item.target.enterpriseId
    && authorization.authorizationStatus === "active" && !authorization.cancelledAt
    && authorization.agentId === item.agentId && authorization.authorizedAt.getTime() === item.confirmedAt;
}
export async function recoverInstalledAuthorization(item: AdminVerification, actor: Actor) {
  if (item.phase !== "recovering" || !item.confirmedAt || !item.verifiedAt || !item.userId || !item.agentId
    || item.target.enterpriseId !== actor.enterpriseId || item.expiresAt <= Date.now()) throw new Error("ADMIN_RECOVERY_CONFIRMATION_INVALID");
  const currentProof = await proof(item);
  const target = item.target;
  const confirmedAt = new Date(item.confirmedAt);
  const confirmationSecond = new Date(Math.floor(item.confirmedAt / 1000) * 1000);
  const auditId = `wecom-recovery-${verificationHash(item.id)}`;
  await prisma.$transaction(async tx => {
    // Match provisionAuthorization's lock order. An exchange/worker cannot claim
    // or replace the selected encrypted credential between validation and commit.
    await tx.$queryRaw`SELECT "authCodeHash" FROM "WecomAuthorizationAttempt" WHERE "authCodeHash" = ${target.attemptHash} FOR UPDATE`;
    const lockKey = createHash("sha256").update(`${target.suiteId}\0${target.corpId}`).digest("hex");
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))::text AS "lockResult"`;
    const where = { suiteId_corpId: { suiteId: target.suiteId, corpId: target.corpId } };
    const authorization = await tx.wecomAuthorization.findUnique({ where });
    const prior = await tx.accountAuditEvent.findUnique({ where: { id: auditId } });
    if (prior) {
      if (prior.enterpriseId !== target.enterpriseId || prior.outcome !== "success"
        || authorization?.authorizationStatus !== "active" || authorization.cancelledAt
        || authorization.agentId !== item.agentId || authorization.enterpriseId !== target.enterpriseId) throw new Error("RECOVERY_ALREADY_SUPERSEDED");
      return;
    }
    if (item.expiresAt <= Date.now() || Date.now() - currentProof.checkedAt > 30_000) throw new Error("ADMIN_VERIFICATION_EXPIRED");
    const platformAdmin = await tx.platformAdmin.findFirst({ where: { id: actor.platformAdminId, enabled: true,
      identity: { id: actor.identityId, enabled: true, mustChangePassword: false } } });
    const impersonation = await tx.platformImpersonationSession.findFirst({ where: { id: actor.impersonationId,
      platformAdminId: actor.platformAdminId, enterpriseId: target.enterpriseId, endedAt: null } });
    const enterprise = await tx.enterprise.findFirst({ where: { id: target.enterpriseId, enterpriseStatus: "active" } });
    if (!platformAdmin || !impersonation || !enterprise) throw new Error("RECOVERY_ACTOR_REVOKED");
    const targets = await tx.wecomAuthorization.count({ where: { suiteId: target.suiteId, enterpriseId: target.enterpriseId } });
    if (targets !== 1 || !authorization || authorization.enterpriseId !== target.enterpriseId
      || authorization.authorizationStatus !== "cancelled" || !authorization.cancelledAt
      || authorization.updatedAt.toISOString() !== target.authorizationUpdatedAt) throw new Error("RECOVERY_TARGET_CHANGED");
    const attempt = await tx.wecomAuthorizationAttempt.findUnique({ where: { authCodeHash: target.attemptHash } });
    const latest = await tx.wecomAuthorizationAttempt.findFirst({ where: { suiteId: target.suiteId, corpId: target.corpId },
      orderBy: [{ createdAt: "desc" }, { authCodeHash: "desc" }] });
    if (!attempt || latest?.authCodeHash !== attempt.authCodeHash || attempt.suiteId !== target.suiteId
      || attempt.corpId !== target.corpId || attempt.status !== "exchanged" || attempt.claimToken || attempt.claimExpiresAt || attempt.completedAt
      || !attempt.permanentCodeCiphertext || verificationHash(attempt.permanentCodeCiphertext) !== target.credentialHash
      || attempt.createdAt <= authorization.cancelledAt) throw new Error("RECOVERY_CREDENTIAL_CHANGED");
    const cancellation = await tx.wecomAuthorizationNotification.findFirst({
      where: { suiteId: target.suiteId, corpId: target.corpId, eventType: "cancel_auth" }, orderBy: { providerEventAt: "desc" }
    });
    if (cancellation && (cancellation.providerEventAt >= confirmationSecond
      || cancellation.providerEventAt.getTime() >= Math.floor(attempt.createdAt.getTime() / 1000) * 1000
      || cancellation.receivedAt.getTime() >= item.createdAt)) throw new Error("RECOVERY_CANCELLED");
    // Snapshot the complete previous cancelled row before changing the canonical
    // (SuiteID, CorpID) record. No old attempt, intent, binding or event is consumed.
    await tx.accountAuditEvent.create({ data: { id: auditId, actorIdentityId: actor.identityId,
      enterpriseId: target.enterpriseId, action: INSTALLED_RECOVERY_ACTION, outcome: "success",
      metadata: { suiteId: target.suiteId, corpId: target.corpId, agentId: item.agentId,
        confirmedAt: confirmedAt.toISOString(), verifiedAt: new Date(item.verifiedAt!).toISOString(),
        sourceAttemptHash: target.attemptHash, officialCheckedAt: new Date(currentProof.checkedAt).toISOString(),
        encryptedEvidence: encryptWecomCredential(JSON.stringify({ previousAuthorization: authorization,
          official: currentProof, platformAdminId: actor.platformAdminId, impersonationId: actor.impersonationId,
          cancellation: cancellation || null, confirmation: "restore-installed-authorization" })) } } });
    await tx.wecomAuthorization.update({ where, data: { permanentCodeCiphertext: attempt.permanentCodeCiphertext,
      agentId: currentProof.agentId, authorizationStatus: "active", cancelledAt: null,
      authorizedAt: confirmedAt, lastAuthCodeHash: null } });
  }, { maxWait: 5_000, timeout: 10_000 });
  clearWecomProviderCaches();
  item.phase = "completed";
}
