import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { opaqueHash } from "@/lib/wecom/datazone-client";

// Durable, fenced leases. Remote calls never hold a database transaction open.
export const READ_RETRY_MS = 5_000;
const LEASE_MS = 5 * 60_000;
export const readCheckpointId = (...parts: string[]) => opaqueHash(JSON.stringify(parts));
type Scope = { id: string; enterpriseId: string; corpId: string; conversationScope?: string; notificationId?: string };
export async function acquireReadCheckpoint(scope: Scope, changedRevision?: string) {
  // PostgreSQL ON CONFLICT DO NOTHING; id is the sole unique constraint.
  // Empty-update upsert in Prisma 6.12 uses a read/create path and can race.
  await prisma.wecomReadCheckpoint.createMany({ data: [scope], skipDuplicates: true });
  const row = await prisma.wecomReadCheckpoint.findUniqueOrThrow({ where: { id: scope.id } });
  const now = new Date();
  const force = changedRevision !== undefined && row.revision !== changedRevision;
  if (row.status === "done" || (row.leaseUntil && row.leaseUntil > now) || (!force && row.nextAttemptAt > now)) return null;
  const leaseToken = randomUUID();
  const acquired = await prisma.wecomReadCheckpoint.updateMany({
    where: { id: row.id, enterpriseId: scope.enterpriseId, corpId: scope.corpId,
      updatedAt: row.updatedAt, OR: [{ leaseUntil: null }, { leaseUntil: { lte: now } }] },
    data: { leaseToken, leaseUntil: new Date(now.getTime() + LEASE_MS), attempts: { increment: 1 } }
  });
  return acquired.count === 1 ? { ...row, leaseToken } : null;
}
export async function finishReadCheckpoint(id: string, leaseToken: string, data: {
  status: string; nextAttemptAt?: Date; payloadJson?: string; revision?: string; errorCode?: string | null;
}) {
  return prisma.wecomReadCheckpoint.updateMany({ where: { id, leaseToken }, data: {
    ...data, leaseToken: null, leaseUntil: null, nextAttemptAt: data.nextAttemptAt ?? new Date(Date.now() + READ_RETRY_MS)
  } });
}
export async function assertReadLease(id: string, leaseToken: string) {
  return Boolean(await prisma.wecomReadCheckpoint.findFirst({ where: { id, leaseToken, leaseUntil: { gt: new Date() } }, select: { id: true } }));
}

