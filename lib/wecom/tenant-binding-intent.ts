import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { configuredSuiteId } from "@/lib/wecom/configuration";
import { verifiedWecomTestInstallBinding, verifiedWecomFormalInstallBinding } from "@/lib/wecom/browser-state";

const BINDING_INTENT_TTL_MS = 10 * 60_000;

export function wecomTenantBindingStateHash(state: string) {
  return createHash("sha256").update(state).digest("hex");
}

export async function createWecomTenantBindingIntent(input: {
  state: string;
  identitySource: string;
  enterpriseId: string;
  platformAdminId?: string;
  impersonationId?: string;
}, now = new Date()) {
  if (input.identitySource !== "platform_impersonation" || !input.platformAdminId || !input.impersonationId) {
    throw new Error("WECOM_TENANT_BINDING_PLATFORM_CONTEXT_REQUIRED");
  }
  const data = {
      stateHash: wecomTenantBindingStateHash(input.state),
      suiteId: configuredSuiteId(),
      enterpriseId: input.enterpriseId,
      platformAdminId: input.platformAdminId,
      impersonationId: input.impersonationId,
      expiresAt: new Date(now.getTime() + BINDING_INTENT_TTL_MS)
  };
  const formalInstall = input.state.startsWith("formal_install.");
  if (!formalInstall && !input.state.startsWith("test_install.")) return prisma.wecomTenantBindingIntent.create({ data });
  const binding = formalInstall ? verifiedWecomFormalInstallBinding(input.state, now.getTime()) : verifiedWecomTestInstallBinding(input.state, now.getTime());
  if (!binding || binding.suiteId !== data.suiteId) throw new Error("WECOM_TENANT_BINDING_STATE_INVALID");
  return prisma.$transaction(async tx => {
    const lockKey = createHash("sha256").update(`${binding.suiteId}\0${binding.corpId}`).digest("hex");
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))::text AS "lockResult"`;
    const existing = await tx.wecomAuthorization.findUnique({ where: { suiteId_corpId: binding } });
    if (!existing || existing.enterpriseId !== input.enterpriseId || (formalInstall
      ? !["active", "cancelled"].includes(existing.authorizationStatus)
      : existing.authorizationStatus !== "active" || existing.cancelledAt)) {
      throw new Error("WECOM_TEST_REAUTH_TARGET_MISMATCH");
    }
    // Retain this marker after expiry/completion: unbound notifications must not
    // replace credentials for an installation selected for browser-only renewal.
    return tx.wecomTenantBindingIntent.create({ data: { ...data, outcome: formalInstall ? "formal_pending" : "test_pending" } });
  });
}

export async function claimWecomTenantBindingIntent(state: string, authCodeHash: string, now = new Date()) {
  const stateHash = wecomTenantBindingStateHash(state);
  const intent = await prisma.wecomTenantBindingIntent.findUnique({ where: { stateHash } });
  if (!intent || intent.suiteId !== configuredSuiteId()) throw new Error("WECOM_TENANT_BINDING_STATE_INVALID");
  if (intent.outcome?.startsWith("test_retired_")) throw new Error("WECOM_TENANT_BINDING_STATE_USED");
  // Bound test/formal authorization is a single browser attempt, including failures.
  if ((state.startsWith("test_install.") || state.startsWith("formal_install.")) && (intent.consumedAt || intent.claimedAuthCodeHash)) {
    throw new Error("WECOM_TENANT_BINDING_STATE_USED");
  }
  if (intent.consumedAt) {
    if (intent.claimedAuthCodeHash === authCodeHash && ["bound", "idempotent"].includes(intent.outcome || "")) return intent;
    throw new Error("WECOM_TENANT_BINDING_STATE_USED");
  }
  if (intent.claimedAuthCodeHash) {
    if (intent.claimedAuthCodeHash === authCodeHash && intent.claimedAt && intent.claimedAt <= intent.expiresAt) return intent;
    throw new Error("WECOM_TENANT_BINDING_STATE_USED");
  }
  if (intent.expiresAt <= now) {
    await prisma.wecomTenantBindingIntent.updateMany({
      where: { stateHash, consumedAt: null, claimedAuthCodeHash: null, outcome: intent.outcome },
      data: { consumedAt: now, outcome: state.startsWith("test_install.") ? "test_expired" : "expired" }
    });
    throw new Error("WECOM_TENANT_BINDING_STATE_EXPIRED");
  }
  const claimed = await prisma.wecomTenantBindingIntent.updateMany({
    where: {
      stateHash,
      suiteId: intent.suiteId,
      expiresAt: { gt: now },
      consumedAt: null,
      claimedAuthCodeHash: null,
      outcome: intent.outcome
    },
    data: { claimedAuthCodeHash: authCodeHash, claimedAt: now }
  });
  if (claimed.count !== 1) throw new Error("WECOM_TENANT_BINDING_STATE_USED");
  return prisma.wecomTenantBindingIntent.findUniqueOrThrow({ where: { stateHash } });
}
