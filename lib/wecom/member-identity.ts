import type { Prisma } from "@prisma/client";
import { randomBytes } from "node:crypto";
import { hashUserPassword } from "@/lib/auth/production-credentials";

// Call only inside the transaction that has locked and verified the official
// SuiteID/CorpID authorization. Email alone never grants an identity association.
export async function ensureWecomMemberIdentity(tx: Prisma.TransactionClient, userId: string, enterpriseId: string) {
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} AND "enterpriseId" = ${enterpriseId} FOR UPDATE`;
  const member = await tx.user.findUnique({ where: { id: userId }, include: { identity: true, enterprise: true } });
  if (!member || member.enterpriseId !== enterpriseId || !member.enabled
    || !["admin", "sales"].includes(member.role) || member.enterprise.enterpriseStatus !== "active") return null;
  if (member.identityId) return member; // Preserve disabled/forced-change/version state.
  await tx.$queryRaw`SELECT 1 AS "locked" FROM pg_advisory_xact_lock(hashtextextended(${`marketclaw:account-email:${member.email}`}, 0))`;
  const collision = await tx.unifiedUser.findUnique({ where: { email: member.email }, select: { id: true } });
  if (collision) throw new Error("WECOM_IDENTITY_ASSOCIATION_CONFLICT");
  // An OAuth-only member receives no usable/shared initial password. Keep an
  // existing password hash if this legacy member already has a website account.
  const passwordHash = member.passwordHash ?? await hashUserPassword(randomBytes(32).toString("base64url"));
  const identity = await tx.unifiedUser.create({ data: {
    email: member.email, name: member.name, passwordHash, enabled: member.enabled,
    authVersion: member.authVersion
  } });
  return tx.user.update({ where: { id: member.id }, data: { identityId: identity.id }, include: { identity: true, enterprise: true } });
}
