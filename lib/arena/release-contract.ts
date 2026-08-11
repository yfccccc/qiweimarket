import { hashBusinessBrainSnapshot, type BusinessBrainSnapshot } from "@/lib/arena/canonical-snapshot";

export class ProductionBrainResolutionError extends Error {
  constructor(public readonly code: string, message: string) {
    super(message);
    this.name = "ProductionBrainResolutionError";
  }
}

type LegacyBusinessPackRecord = {
  id: string;
  enterpriseId: string;
  enabled: boolean;
  projectId: string | null;
  revision: number | null;
  lifecycle: string | null;
  configJson: unknown | null;
  contentHash: string | null;
};

type ProjectRecord = {
  id: string;
  enterpriseId: string;
  key: string;
  arenaEnabled: boolean;
  activeReleaseId: string | null;
};

type ReleaseRecord = {
  id: string;
  enterpriseId: string;
  projectId: string;
  releaseNumber: number;
  releaseKind: string;
  snapshotHash: string;
  snapshotJson: unknown;
};

export type ProductionBrainResolution =
  | {
      mode: "legacy_v1";
      enterpriseId: string;
      businessPackId: string;
      projectId: null;
      releaseId: null;
    }
  | {
      mode: "active_release";
      enterpriseId: string;
      businessPackId: string;
      projectId: string;
      releaseId: string;
      releaseNumber: number;
      snapshotHash: string;
      snapshot: BusinessBrainSnapshot;
    };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function assertObjectArray(
  value: unknown,
  name: string,
  requiredStrings: string[],
  nonEmptyStrings: string[] = requiredStrings
) {
  if (!Array.isArray(value)) {
    throw new ProductionBrainResolutionError("INVALID_RELEASE_SNAPSHOT", `Active Release ${name} must be an array`);
  }
  for (const item of value) {
    if (!isPlainObject(item)) {
      throw new ProductionBrainResolutionError("INVALID_RELEASE_SNAPSHOT", `Active Release ${name} contains an invalid item`);
    }
    for (const key of requiredStrings) {
      if (typeof item[key] !== "string" || (nonEmptyStrings.includes(key) && !isNonEmptyString(item[key]))) {
        throw new ProductionBrainResolutionError("INVALID_RELEASE_SNAPSHOT", `Active Release ${name}.${key} is invalid`);
      }
    }
  }
}

export function validateBusinessBrainSnapshot(value: unknown): BusinessBrainSnapshot {
  if (!isPlainObject(value)) {
    throw new ProductionBrainResolutionError("INVALID_RELEASE_SNAPSHOT", "Active Release snapshot is not an object");
  }
  if (value.snapshotSchemaVersion !== "marketclaw-business-brain/v1"
    || !isPlainObject(value.productionBinding)
    || !isNonEmptyString(value.productionBinding.enterpriseId)
    || !isNonEmptyString(value.productionBinding.businessPackId)
    || !isPlainObject(value.behavior)
    || !isPlainObject(value.provenance)) {
    throw new ProductionBrainResolutionError("INVALID_RELEASE_SNAPSHOT", "Active Release snapshot contract is invalid");
  }
  const behavior = value.behavior;
  for (const key of ["domain", "runtimePolicyKey", "runtimeEngineVersion"]) {
    if (!isNonEmptyString(behavior[key])) {
      throw new ProductionBrainResolutionError("INVALID_RELEASE_SNAPSHOT", `Active Release behavior.${key} is invalid`);
    }
  }
  for (const key of ["config", "rules", "modelRuntime"]) {
    if (!isPlainObject(behavior[key])) {
      throw new ProductionBrainResolutionError("INVALID_RELEASE_SNAPSHOT", `Active Release behavior.${key} must be an object`);
    }
  }
  assertObjectArray(behavior.knowledge, "behavior.knowledge", ["type", "contentHash", "normalizedText"], ["type", "contentHash"]);
  assertObjectArray(behavior.arsenal, "behavior.arsenal", ["key", "title", "category", "description", "script"], ["key", "title", "category"]);
  assertObjectArray(behavior.replyPhrases, "behavior.replyPhrases", ["key", "title", "content"], ["key", "title"]);
  return value as unknown as BusinessBrainSnapshot;
}

function isLegacyBusinessPack(
  record: LegacyBusinessPackRecord | null,
  input: { enterpriseId: string; businessPackId: string }
): record is LegacyBusinessPackRecord {
  return Boolean(record
    && record.enterpriseId === input.enterpriseId
    && record.id === input.businessPackId
    && record.enabled
    && record.projectId === null
    && record.revision === null
    && record.lifecycle === null
    && record.configJson === null
    && record.contentHash === null);
}

export function resolveProductionBrainContract(input: {
  enterpriseId: string;
  businessPackId: string;
  projectKey?: string;
  projectArenaFeatureEnabled: boolean;
  legacyBusinessPack: LegacyBusinessPackRecord | null;
  project: ProjectRecord | null;
  activeRelease: ReleaseRecord | null;
}): ProductionBrainResolution {
  const useLegacy = !input.projectArenaFeatureEnabled || !input.projectKey;
  if (useLegacy) {
    const legacy = input.legacyBusinessPack;
    if (!isLegacyBusinessPack(legacy, input)) {
      throw new ProductionBrainResolutionError("V1_BUSINESS_PACK_UNAVAILABLE", "V1 BusinessPack is unavailable or out of scope");
    }
    return {
      mode: "legacy_v1",
      enterpriseId: input.enterpriseId,
      businessPackId: legacy.id,
      projectId: null,
      releaseId: null
    };
  }

  const project = input.project;
  if (!project || project.enterpriseId !== input.enterpriseId || project.key !== input.projectKey) {
    throw new ProductionBrainResolutionError("PROJECT_OUT_OF_SCOPE", "Project is unavailable or belongs to another enterprise");
  }
  const legacy = input.legacyBusinessPack;
  if (!isLegacyBusinessPack(legacy, input)) {
    throw new ProductionBrainResolutionError("V1_BUSINESS_PACK_UNAVAILABLE", "Release target BusinessPack is unavailable or out of scope");
  }
  if (!project.arenaEnabled) {
    throw new ProductionBrainResolutionError("PROJECT_ARENA_DISABLED", "Project Arena is not enabled");
  }
  if (!project.activeReleaseId) {
    throw new ProductionBrainResolutionError("ACTIVE_RELEASE_REQUIRED", "Arena-enabled Project has no active Release");
  }

  const release = input.activeRelease;
  if (!release
    || release.id !== project.activeReleaseId
    || release.projectId !== project.id
    || release.enterpriseId !== input.enterpriseId) {
    throw new ProductionBrainResolutionError("ACTIVE_RELEASE_OUT_OF_SCOPE", "Active Release does not belong to the requested Project");
  }
  const snapshot = validateBusinessBrainSnapshot(release.snapshotJson);
  const calculatedHash = hashBusinessBrainSnapshot(snapshot);
  if (calculatedHash !== release.snapshotHash) {
    throw new ProductionBrainResolutionError("ACTIVE_RELEASE_HASH_MISMATCH", "Active Release snapshot hash is invalid");
  }
  if (snapshot.productionBinding.enterpriseId !== input.enterpriseId || snapshot.productionBinding.businessPackId !== input.businessPackId) {
    throw new ProductionBrainResolutionError("ACTIVE_RELEASE_BUSINESS_PACK_MISMATCH", "Active Release targets another production BusinessPack");
  }

  return {
    mode: "active_release",
    enterpriseId: input.enterpriseId,
    businessPackId: input.businessPackId,
    projectId: project.id,
    releaseId: release.id,
    releaseNumber: release.releaseNumber,
    snapshotHash: release.snapshotHash,
    snapshot
  };
}
