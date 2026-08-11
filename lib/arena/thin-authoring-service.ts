import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import {
  buildBusinessBrainSnapshot,
  hashCanonical,
  hashBusinessBrainSnapshot,
  type BusinessBrainSnapshot
} from "@/lib/arena/canonical-snapshot";
import type { PreparedKnowledgeSource } from "@/lib/arena/knowledge-storage-contract";
import { sequence1RepositoryInternals } from "@/lib/arena/project-arena-repository";
import { validateBusinessBrainSnapshot } from "@/lib/arena/release-contract";

type ArenaDb = Prisma.TransactionClient;

export type KnowledgeAuthoringInput = PreparedKnowledgeSource & { id: string; name: string };

export type ThinCandidateInput = {
  id: string;
  enterpriseId: string;
  projectId: string;
  revision: number;
  name: string;
  productionBusinessPackId: "bp-sales-sample";
  knowledge: KnowledgeAuthoringInput[];
  intentRules: Record<string, string[]>;
  behaviorAllowlist: string[];
  bindingRevision: number;
};

function objectValue(value: unknown, name: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${name} must be an object`);
  return value as Record<string, unknown>;
}

function arrayValue(value: unknown, name: string): Array<Record<string, unknown>> {
  if (!Array.isArray(value) || value.some(item => !item || typeof item !== "object" || Array.isArray(item))) {
    throw new Error(`${name} must be an object array`);
  }
  return value as Array<Record<string, unknown>>;
}

export function hashNormalizedKnowledgeText(normalizedText: string) {
  return createHash("sha256").update(normalizedText, "utf8").digest("hex");
}

async function buildCandidateSnapshot(tx: ArenaDb, input: ThinCandidateInput) {
  const baseline = await sequence1RepositoryInternals.buildV1CompatibilitySnapshot(tx, {
    enterpriseId: input.enterpriseId,
    businessPackId: input.productionBusinessPackId
  });
  const baselineBehavior = objectValue(baseline.snapshot.behavior, "V1 compatibility behavior");
  const snapshot = buildBusinessBrainSnapshot({
    productionBinding: { enterpriseId: input.enterpriseId, businessPackId: input.productionBusinessPackId },
    domain: String(baselineBehavior.domain),
    runtimePolicyKey: String(baselineBehavior.runtimePolicyKey),
    runtimeEngineVersion: String(baselineBehavior.runtimeEngineVersion),
    config: {
      project: { id: input.projectId },
      candidate: { key: input.id, revision: input.revision },
      bindingRevision: input.bindingRevision,
      behaviorAllowlist: [...input.behaviorAllowlist].sort(),
      intentRules: Object.fromEntries(Object.entries(input.intentRules)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([intent, patterns]) => [intent, [...patterns].sort()])),
      knowledgeManifest: input.knowledge.map(item => ({
        key: item.id,
        name: item.name,
        storageRef: item.storageRef,
        type: item.type,
        fileSizeBytes: item.fileSizeBytes,
        contentHash: item.contentHash
      })).sort((left, right) => left.key.localeCompare(right.key))
    },
    rules: baselineBehavior.rules,
    knowledge: input.knowledge.map(item => ({
      type: item.type,
      contentHash: item.contentHash,
      normalizedText: item.normalizedText
    })),
    arsenal: arrayValue(baselineBehavior.arsenal, "V1 arsenal") as Parameters<typeof buildBusinessBrainSnapshot>[0]["arsenal"],
    replyPhrases: arrayValue(baselineBehavior.replyPhrases, "V1 reply phrases") as Parameters<typeof buildBusinessBrainSnapshot>[0]["replyPhrases"],
    modelRuntime: baselineBehavior.modelRuntime
  }, {
    source: "sequence2-thin-authoring",
    sourceBusinessPackId: input.productionBusinessPackId,
    candidateKey: input.id,
    knowledgeSourceKeys: input.knowledge.map(item => item.id).sort()
  });
  return { snapshot, snapshotHash: hashBusinessBrainSnapshot(snapshot) };
}

export async function authorThinCandidate(tx: ArenaDb, input: ThinCandidateInput) {
  if (!Number.isSafeInteger(input.revision) || input.revision <= 0) throw new Error("Candidate revision must be positive");
  if (input.knowledge.length === 0) throw new Error("At least one controlled KnowledgeSource is required");
  const project = await tx.project.findFirst({ where: { id: input.projectId, enterpriseId: input.enterpriseId } });
  if (!project) throw new Error("Project is unavailable or out of enterprise scope");
  for (const item of input.knowledge) {
    if (hashNormalizedKnowledgeText(item.normalizedText) !== item.contentHash) throw new Error("Knowledge content hash mismatch before authoring");
  }
  const { snapshot, snapshotHash } = await buildCandidateSnapshot(tx, input);
  const candidate = await tx.businessPack.create({
    data: {
      id: input.id,
      enterpriseId: input.enterpriseId,
      projectId: input.projectId,
      name: input.name,
      enabled: false,
      revision: input.revision,
      lifecycle: "locked",
      configJson: snapshot as unknown as Prisma.InputJsonValue,
      contentHash: snapshotHash
    }
  });
  await tx.knowledgeSource.createMany({
    data: input.knowledge.map(item => ({
      id: item.id,
      enterpriseId: input.enterpriseId,
      projectId: input.projectId,
      businessPackId: candidate.id,
      name: item.name,
      type: item.type,
      storageRef: item.storageRef,
      fileSizeBytes: item.fileSizeBytes,
      contentHash: item.contentHash,
      normalizedText: item.normalizedText,
      lifecycle: "included"
    }))
  });
  return { candidate, snapshot, snapshotHash };
}

export async function verifyThinCandidateIntegrity(tx: ArenaDb, input: {
  enterpriseId: string;
  projectId: string;
  candidateId: string;
}) {
  const candidate = await tx.businessPack.findFirst({
    where: { id: input.candidateId, enterpriseId: input.enterpriseId, projectId: input.projectId },
    include: { knowledgeSources: { orderBy: { id: "asc" } } }
  });
  if (!candidate || candidate.enabled || candidate.lifecycle !== "locked" || !candidate.contentHash || !candidate.configJson) {
    throw new Error("Candidate is unavailable, enabled, or not locked");
  }
  const snapshot = validateBusinessBrainSnapshot(candidate.configJson);
  if (hashBusinessBrainSnapshot(snapshot) !== candidate.contentHash) throw new Error("Candidate snapshot hash mismatch");
  for (const source of candidate.knowledgeSources) {
    if (source.lifecycle !== "included" || hashNormalizedKnowledgeText(source.normalizedText) !== source.contentHash) {
      throw new Error(`Knowledge hash mismatch: ${source.id}`);
    }
  }
  const behavior = objectValue(snapshot.behavior, "Candidate behavior");
  const config = objectValue(behavior.config, "Candidate behavior config");
  const manifest = arrayValue(config.knowledgeManifest, "Candidate knowledge manifest");
  const expected = candidate.knowledgeSources.map(source => ({
    key: source.id,
    name: source.name,
    storageRef: source.storageRef,
    type: source.type,
    fileSizeBytes: source.fileSizeBytes,
    contentHash: source.contentHash
  })).sort((left, right) => left.key.localeCompare(right.key));
  if (hashCanonical(manifest) !== hashCanonical(expected)) throw new Error("Candidate knowledge manifest mismatch");
  return { candidate, snapshot, snapshotHash: candidate.contentHash, knowledge: candidate.knowledgeSources };
}
