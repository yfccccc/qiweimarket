import type { Prisma, PrismaClient } from "@prisma/client";
import { availableArsenalWhere } from "@/lib/integration/arsenal-access";
import { buildBusinessBrainSnapshot, hashBusinessBrainSnapshot, hashCanonical } from "@/lib/arena/canonical-snapshot";
import { resolveProductionBrainContract } from "@/lib/arena/release-contract";

type ArenaDb = Prisma.TransactionClient;

const V1_COMPATIBILITY_RUNTIME = {
  "bp-sales-sample": {
    domain: "sales",
    runtimePolicyKey: "sales-advisor-v1",
    runtimeEngineVersion: "marketclaw-local-rules@910ac3657be057012c60fcae649dfeb77e7a6f00",
    rules: {
      customerContextSource: "business-pack-and-customer",
      staleAnalysisBlocked: true,
      staleReplyBlocked: true,
      internalAnalysisCustomerReplyBoundary: true,
      automaticExternalSend: false,
      fallbackPolicy: "same-domain-local-sales"
    }
  }
} as const;

function parseJsonObject(value: string) {
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function runtimeContractFor(businessPackId: string) {
  const contract = V1_COMPATIBILITY_RUNTIME[businessPackId as keyof typeof V1_COMPATIBILITY_RUNTIME];
  if (!contract) throw new Error(`No approved V1 compatibility runtime contract for ${businessPackId}`);
  return contract;
}

async function buildV1CompatibilitySnapshot(db: ArenaDb, input: { enterpriseId: string; businessPackId: string }) {
  const pack = await db.businessPack.findFirst({
    where: { id: input.businessPackId, enterpriseId: input.enterpriseId, enabled: true, projectId: null }
  });
  if (!pack) throw new Error("Approved V1 BusinessPack is unavailable or already assigned to a Project");
  const [arsenal, replyPhrases] = await Promise.all([
    db.arsenalItem.findMany({
      // Imported assets stay live and revocable; do not freeze them into a BusinessPack snapshot.
      where: { enterpriseId: input.enterpriseId, businessPackId: pack.id, ...availableArsenalWhere(), sourceAssetId:null },
      orderBy: { id: "asc" }
    }),
    db.replyPhrase.findMany({
      where: { enterpriseId: input.enterpriseId, businessPackId: pack.id, enabled: true },
      orderBy: { id: "asc" }
    })
  ]);
  const runtime = runtimeContractFor(pack.id);
  const snapshot = buildBusinessBrainSnapshot({
    productionBinding: { enterpriseId: input.enterpriseId, businessPackId: pack.id },
    ...runtime,
    config: {},
    knowledge: [],
    arsenal: arsenal.map(item => ({
      key: item.id,
      title: item.title,
      category: item.category,
      description: item.description,
      script: item.script,
      content: parseJsonObject(item.contentJson)
    })),
    replyPhrases: replyPhrases.map(item => ({ key: item.id, title: item.title, content: item.content })),
    modelRuntime: { adapter: "local-rules", externalProvider: false }
  }, {
    baselineCommit: "910ac3657be057012c60fcae649dfeb77e7a6f00",
    sourceBusinessPackId: pack.id,
    productionBusinessPackId: pack.id,
    arsenalItemIds: arsenal.map(item => item.id).sort(),
    replyPhraseIds: replyPhrases.map(item => item.id).sort()
  });
  return { pack, snapshot, snapshotHash: hashBusinessBrainSnapshot(snapshot) };
}

function releaseEvents(value: Prisma.JsonValue): Array<Record<string, Prisma.JsonValue>> {
  if (!Array.isArray(value)) throw new Error("Project releaseEventsJson must be an array");
  return value.map(item => {
    if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error("Invalid release event");
    return item as Record<string, Prisma.JsonValue>;
  });
}

async function activateCompatibilityRelease(
  tx: ArenaDb,
  project: {
    id: string;
    enterpriseId: string;
    activeReleaseId: string | null;
    arenaEnabled: boolean;
    releasePointerRevision: number;
    releaseEventsJson: Prisma.JsonValue;
  },
  releaseId: string,
  event: Record<string, Prisma.JsonValue>
) {
  if (project.activeReleaseId && project.activeReleaseId !== releaseId) {
    throw new Error("Compatibility activation cannot replace another active Release");
  }
  if (project.activeReleaseId === releaseId) {
    if (!project.arenaEnabled) throw new Error("Project active Release state is inconsistent");
    return project;
  }
  if (project.arenaEnabled) throw new Error("Arena-enabled Project has no active Release");
  const updated = await tx.project.updateMany({
    where: {
      id: project.id,
      enterpriseId: project.enterpriseId,
      activeReleaseId: null,
      releasePointerRevision: project.releasePointerRevision
    },
    data: {
      activeReleaseId: releaseId,
      arenaEnabled: true,
      releasePointerRevision: { increment: 1 },
      releaseEventsJson: [...releaseEvents(project.releaseEventsJson), event] as Prisma.InputJsonValue
    }
  });
  if (updated.count !== 1) throw new Error("Concurrent Release pointer update detected");
  return tx.project.findUniqueOrThrow({ where: { id: project.id } });
}

export type V1CompatibilityImportInput = {
  enterpriseId: string;
  sourceBusinessPackId: "bp-sales-sample";
  projectId: string;
  projectKey: string;
  projectName: string;
  actor: string;
  reason: string;
  activate?: boolean;
};

export async function importV1CompatibilityReleaseWithinTransaction(tx: ArenaDb, input: V1CompatibilityImportInput) {
  if (!input.reason.trim()) throw new Error("Compatibility import reason is required");
  const existingProject = await tx.project.findUnique({
    where: { enterpriseId_key: { enterpriseId: input.enterpriseId, key: input.projectKey } }
  });
  if (existingProject && existingProject.id !== input.projectId) throw new Error("Project key is already in use");
  const project = existingProject ?? await tx.project.create({
    data: {
      id: input.projectId,
      enterpriseId: input.enterpriseId,
      key: input.projectKey,
      name: input.projectName,
      arenaEnabled: false,
      releaseEventsJson: []
    }
  });
  const { pack, snapshot, snapshotHash } = await buildV1CompatibilitySnapshot(tx, {
    enterpriseId: input.enterpriseId,
    businessPackId: input.sourceBusinessPackId
  });
  const existingRelease = await tx.businessPackRelease.findUnique({
    where: { projectId_releaseNumber: { projectId: project.id, releaseNumber: 0 } }
  });
  if (existingRelease) {
    if (existingRelease.releaseKind !== "v1_compatibility"
      || existingRelease.enterpriseId !== input.enterpriseId
      || existingRelease.sourceBusinessPackId !== pack.id
      || existingRelease.sourceBusinessPackEnterpriseId !== input.enterpriseId
      || existingRelease.snapshotHash !== snapshotHash
      || hashBusinessBrainSnapshot(existingRelease.snapshotJson as unknown as Parameters<typeof hashBusinessBrainSnapshot>[0]) !== snapshotHash) {
      throw new Error("Existing V1 compatibility Release does not match the approved snapshot");
    }
    if (input.activate) {
      const activationEvent = {
        action: "ACTIVATE_V1_COMPATIBILITY",
        actor: input.actor,
        timestamp: new Date().toISOString(),
        reason: input.reason,
        sourceRelease: project.activeReleaseId,
        targetRelease: existingRelease.id
      };
      const activatedProject = await activateCompatibilityRelease(tx, project, existingRelease.id, activationEvent);
      return { project: activatedProject, release: existingRelease, created: false, sourceBusinessPackHash: snapshotHash };
    }
    return { project, release: existingRelease, created: false, sourceBusinessPackHash: snapshotHash };
  }
  const release = await tx.businessPackRelease.create({
    data: {
      enterpriseId: input.enterpriseId,
      projectId: project.id,
      sourceBusinessPackId: pack.id,
      sourceBusinessPackEnterpriseId: input.enterpriseId,
      sourceBusinessPackHash: snapshotHash,
      releaseNumber: 0,
      displayName: "V1 Compatibility Baseline",
      releaseKind: "v1_compatibility",
      snapshotJson: snapshot as unknown as Prisma.InputJsonValue,
      snapshotHash,
      modelRuntimeSnapshot: { adapter: "local-rules", externalProvider: false },
      humanAcceptanceSnapshot: {
        decision: "PASS",
        basis: "MARKETCLAW_V1_ACCEPTED_BASELINE",
        overrideReason: null
      },
      publishedBy: input.actor
    }
  });
  const event = {
    action: input.activate ? "IMPORT_AND_ACTIVATE_V1_COMPATIBILITY" : "IMPORT_V1_COMPATIBILITY",
    actor: input.actor,
    timestamp: new Date().toISOString(),
    reason: input.reason,
    sourceRelease: null,
    targetRelease: release.id
  };
  const events = [...releaseEvents(project.releaseEventsJson), event] as Prisma.InputJsonValue;
  const updatedProject = input.activate
    ? await activateCompatibilityRelease(tx, project, release.id, event)
    : await tx.project.update({
        where: { id: project.id },
        data: { releaseEventsJson: events }
      });
  return { project: updatedProject, release, created: true, sourceBusinessPackHash: snapshotHash };
}

export async function importV1CompatibilityRelease(prisma: PrismaClient, input: V1CompatibilityImportInput) {
  return prisma.$transaction(tx => importV1CompatibilityReleaseWithinTransaction(tx, input));
}

export async function createProjectCandidate(db: ArenaDb, input: {
  id: string;
  enterpriseId: string;
  projectId: string;
  revision: number;
  name: string;
  config: Prisma.InputJsonValue;
}) {
  const project = await db.project.findFirst({ where: { id: input.projectId, enterpriseId: input.enterpriseId } });
  if (!project) throw new Error("Project is unavailable or out of enterprise scope");
  if (!Number.isSafeInteger(input.revision) || input.revision <= 0) throw new Error("Candidate revision must be positive");
  return db.businessPack.create({
    data: {
      id: input.id,
      enterpriseId: input.enterpriseId,
      projectId: project.id,
      name: input.name,
      enabled: false,
      revision: input.revision,
      lifecycle: "draft",
      configJson: input.config,
      contentHash: hashCanonical(input.config)
    }
  });
}

export async function resolveProductionBrain(db: ArenaDb, input: {
  enterpriseId: string;
  businessPackId: string;
  projectKey?: string;
  projectArenaFeatureEnabled: boolean;
}) {
  const legacyBusinessPack = await db.businessPack.findFirst({
    where: {
      id: input.businessPackId,
      enterpriseId: input.enterpriseId,
      enabled: true,
      projectId: null,
      revision: null,
      lifecycle: null,
      contentHash: null
    },
    select: {
      id: true,
      enterpriseId: true,
      enabled: true,
      projectId: true,
      revision: true,
      lifecycle: true,
      configJson: true,
      contentHash: true
    }
  });
  const project = input.projectArenaFeatureEnabled && input.projectKey
    ? await db.project.findUnique({
        where: { enterpriseId_key: { enterpriseId: input.enterpriseId, key: input.projectKey } },
        select: { id: true, enterpriseId: true, key: true, arenaEnabled: true, activeReleaseId: true }
      })
    : null;
  const activeRelease = project?.activeReleaseId
    ? await db.businessPackRelease.findFirst({
        where: { id: project.activeReleaseId, enterpriseId: input.enterpriseId, projectId: project.id },
        select: {
          id: true,
          enterpriseId: true,
          projectId: true,
          releaseNumber: true,
          releaseKind: true,
          snapshotHash: true,
          snapshotJson: true
        }
      })
    : null;
  return resolveProductionBrainContract({ ...input, legacyBusinessPack, project, activeRelease });
}

export const sequence1RepositoryInternals = { buildV1CompatibilitySnapshot };
