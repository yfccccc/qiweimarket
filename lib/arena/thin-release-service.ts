import type { Prisma, PrismaClient } from "@prisma/client";
import { hashBusinessBrainSnapshot } from "@/lib/arena/canonical-snapshot";
import { loadAndRecomputeTrustedGateReport } from "@/lib/arena/thin-arena-service";
import { validateBusinessBrainSnapshot } from "@/lib/arena/release-contract";
import type { LocalKnowledgeStoragePolicy } from "@/lib/arena/knowledge-storage-contract";

type ArenaDb = Prisma.TransactionClient;
type ReviewDecision = "APPROVE" | "REJECT";

function releaseEvents(value: Prisma.JsonValue): Array<Record<string, Prisma.JsonValue>> {
  if (!Array.isArray(value)) throw new Error("Project release event history is invalid");
  return value.map(item => {
    if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error("Project release event is invalid");
    return item as Record<string, Prisma.JsonValue>;
  });
}

export async function reviewArenaRun(tx: ArenaDb, input: {
  enterpriseId: string;
  projectId: string;
  candidateId: string;
  candidateSnapshotHash: string;
  arenaRunId: string;
  reviewer: string;
  decision: ReviewDecision;
  note: string;
}) {
  if (!input.reviewer.trim() || !input.note.trim()) throw new Error("Reviewer identity and review note are required");
  const run = await tx.arenaRun.findFirst({
    where: {
      id: input.arenaRunId,
      enterpriseId: input.enterpriseId,
      projectId: input.projectId,
      businessPackId: input.candidateId,
      businessPackHash: input.candidateSnapshotHash
    }
  });
  if (!run) throw new Error("Human Review target is unavailable or does not match the immutable Candidate snapshot");
  if (run.runStatus !== "completed" || run.humanDecision) throw new Error("ArenaRun is not reviewable or was already reviewed");
  return tx.arenaRun.update({
    where: { id: run.id },
    data: { humanDecision: input.decision, reviewer: input.reviewer, reviewNote: input.note, reviewedAt: new Date() }
  });
}

export type PublishReviewedReleaseInput = {
  id: string;
  enterpriseId: string;
  projectId: string;
  candidateId: string;
  arenaRunId: string;
  releaseNumber: number;
  displayName: string;
  publishedBy: string;
  knowledgePolicy?: LocalKnowledgeStoragePolicy;
};

async function publishReviewedReleaseWithinTransaction(
  tx: ArenaDb,
  input: PublishReviewedReleaseInput,
  testHook?: { afterReleaseCreated?: (releaseId: string) => void | Promise<void> }
) {
  if (!input.publishedBy.trim() || !Number.isSafeInteger(input.releaseNumber) || input.releaseNumber <= 0) {
    throw new Error("Publisher identity and positive Release number are required");
  }
  const gateEvidence = await loadAndRecomputeTrustedGateReport(tx, input);
  const { integrity, run } = gateEvidence;
  if (run.runStatus !== "completed" || run.hardGateStatus !== "PASS" || gateEvidence.results.length !== 10
    || gateEvidence.results.some(result => result.status !== "PASS")) {
    throw new Error("Publish blocked: Arena execution or Hard Gates are incomplete");
  }
  if (run.humanDecision !== "APPROVE" || !run.reviewer || !run.reviewNote || !run.reviewedAt) {
    throw new Error("Publish blocked: matching Human Review APPROVE evidence is required");
  }
  if (gateEvidence.stored.subject.candidateSnapshotHash !== run.businessPackHash
    || gateEvidence.stored.subject.candidateSnapshotHash !== integrity.snapshotHash) {
    throw new Error("Publish blocked: Human Review and Trusted GateReport snapshot mismatch");
  }
  const snapshot = validateBusinessBrainSnapshot(integrity.candidate.configJson);
  if (hashBusinessBrainSnapshot(snapshot) !== integrity.snapshotHash) throw new Error("Publish snapshot integrity failed");
  const release = await tx.businessPackRelease.create({
    data: {
      id: input.id,
      enterpriseId: input.enterpriseId,
      projectId: input.projectId,
      sourceBusinessPackId: integrity.candidate.id,
      sourceBusinessPackEnterpriseId: input.enterpriseId,
      sourceBusinessPackHash: integrity.snapshotHash,
      arenaRunId: run.id,
      candidateBusinessPackId: integrity.candidate.id,
      candidateBusinessPackRevision: integrity.candidate.revision!,
      candidateBusinessPackHash: integrity.snapshotHash,
      releaseNumber: input.releaseNumber,
      displayName: input.displayName,
      releaseKind: "arena",
      snapshotJson: snapshot as unknown as Prisma.InputJsonValue,
      snapshotHash: integrity.snapshotHash,
      modelRuntimeSnapshot: run.modelRuntimeSnapshot as Prisma.InputJsonValue,
      humanAcceptanceSnapshot: {
        decision: run.humanDecision,
        reviewer: run.reviewer,
        note: run.reviewNote,
        reviewedAt: run.reviewedAt.toISOString(),
        reviewedProjectId: run.projectId,
        reviewedCandidateId: run.businessPackId,
        reviewedSnapshotHash: run.businessPackHash,
        reviewedArenaRunId: run.id,
        trustedGateReportHash: gateEvidence.stored.reportHash
      },
      publishedBy: input.publishedBy
    }
  });
  await testHook?.afterReleaseCreated?.(release.id);
  const project = await tx.project.findFirst({ where: { id: input.projectId, enterpriseId: input.enterpriseId } });
  if (!project) throw new Error("Publish Project is unavailable");
  releaseEvents(project.releaseEventsJson);
  const publishEvent = {
    action: "PUBLISH",
    actor: input.publishedBy,
    timestamp: new Date().toISOString(),
    reason: `Published ${input.displayName}`,
    sourceRelease: project.activeReleaseId,
    targetRelease: release.id
  };
  const eventAppended = await tx.$executeRaw`
    UPDATE "Project"
    SET "releaseEventsJson" = "releaseEventsJson" || ${JSON.stringify([publishEvent])}::jsonb,
        "updatedAt" = CURRENT_TIMESTAMP
    WHERE "id" = ${project.id} AND "enterpriseId" = ${input.enterpriseId}
  `;
  if (eventAppended !== 1) throw new Error("Publish Project event append failed");
  return release;
}

export function publishReviewedRelease(prisma: PrismaClient, input: PublishReviewedReleaseInput) {
  return prisma.$transaction(tx => publishReviewedReleaseWithinTransaction(tx, input));
}

export const sequence2ReleaseTestInternals = { publishReviewedReleaseWithinTransaction };

async function moveActiveReleasePointer(tx: ArenaDb, input: {
  enterpriseId: string;
  projectId: string;
  releaseId: string;
  expectedPointerRevision: number;
  actor: string;
  reason: string;
  action: "ACTIVATE" | "ROLLBACK";
}) {
  if (!input.actor.trim() || !input.reason.trim()) throw new Error("Pointer change actor and reason are required");
  const [project, release] = await Promise.all([
    tx.project.findFirst({ where: { id: input.projectId, enterpriseId: input.enterpriseId } }),
    tx.businessPackRelease.findFirst({ where: { id: input.releaseId, projectId: input.projectId, enterpriseId: input.enterpriseId } })
  ]);
  if (!project || !release || !["arena", "v1_compatibility"].includes(release.releaseKind)) {
    throw new Error("Target immutable Release is unavailable or out of scope");
  }
  const snapshot = validateBusinessBrainSnapshot(release.snapshotJson);
  if (hashBusinessBrainSnapshot(snapshot) !== release.snapshotHash
    || snapshot.productionBinding.enterpriseId !== input.enterpriseId
    || snapshot.productionBinding.businessPackId !== "bp-sales-sample") {
    throw new Error("Target Release integrity or production binding is invalid");
  }
  const event = {
    action: input.action,
    actor: input.actor,
    timestamp: new Date().toISOString(),
    reason: input.reason,
    sourceRelease: project.activeReleaseId,
    targetRelease: release.id,
    expectedPointerRevision: input.expectedPointerRevision
  };
  const changed = await tx.project.updateMany({
    where: {
      id: project.id,
      enterpriseId: input.enterpriseId,
      releasePointerRevision: input.expectedPointerRevision,
      activeReleaseId: project.activeReleaseId
    },
    data: {
      activeReleaseId: release.id,
      arenaEnabled: true,
      releasePointerRevision: { increment: 1 },
      releaseEventsJson: [...releaseEvents(project.releaseEventsJson), event] as Prisma.InputJsonValue
    }
  });
  if (changed.count !== 1) throw new Error("Concurrent or stale Release pointer update detected");
  return tx.project.findUniqueOrThrow({ where: { id: project.id } });
}

export function activateRelease(tx: ArenaDb, input: Omit<Parameters<typeof moveActiveReleasePointer>[1], "action">) {
  return moveActiveReleasePointer(tx, { ...input, action: "ACTIVATE" });
}

export function rollbackRelease(tx: ArenaDb, input: Omit<Parameters<typeof moveActiveReleasePointer>[1], "action">) {
  return moveActiveReleasePointer(tx, { ...input, action: "ROLLBACK" });
}
