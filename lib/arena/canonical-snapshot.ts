import { createHash } from "node:crypto";

type CanonicalPrimitive = null | boolean | number | string;
export type CanonicalValue = CanonicalPrimitive | CanonicalValue[] | { [key: string]: CanonicalValue };

export type BusinessBrainBehaviorInput = {
  productionBinding: {
    enterpriseId: string;
    businessPackId: string;
  };
  domain: string;
  runtimePolicyKey: string;
  runtimeEngineVersion: string;
  config?: unknown;
  rules?: unknown;
  knowledge?: Array<{ type: string; contentHash: string; normalizedText: string }>;
  arsenal?: Array<{ key: string; title: string; category: string; description: string; script: string; content?: unknown }>;
  replyPhrases?: Array<{ key: string; title: string; content: string }>;
  modelRuntime?: unknown;
};

export type BusinessBrainSnapshot = {
  snapshotSchemaVersion: "marketclaw-business-brain/v1";
  productionBinding: {
    enterpriseId: string;
    businessPackId: string;
  };
  behavior: CanonicalValue;
  provenance: CanonicalValue;
};

function normalizeNumber(value: number) {
  if (!Number.isFinite(value)) throw new TypeError("Canonical JSON only supports finite numbers");
  return Object.is(value, -0) ? 0 : value;
}

export function canonicalize(value: unknown): CanonicalValue {
  if (value === null) return null;
  if (typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") return normalizeNumber(value);
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(item => canonicalize(item));
  if (typeof value === "object") {
    const output: Record<string, CanonicalValue> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const item = (value as Record<string, unknown>)[key];
      if (item !== undefined) output[key] = canonicalize(item);
    }
    return output;
  }
  throw new TypeError(`Unsupported canonical JSON value: ${typeof value}`);
}

export function canonicalStringify(value: unknown) {
  return JSON.stringify(canonicalize(value));
}

export function hashCanonical(value: unknown) {
  return createHash("sha256").update(canonicalStringify(value), "utf8").digest("hex");
}

function stableSort<T>(items: T[]) {
  return [...items].sort((left, right) => {
    const leftValue = canonicalStringify(left);
    const rightValue = canonicalStringify(right);
    return leftValue < rightValue ? -1 : leftValue > rightValue ? 1 : 0;
  });
}

function normalizeText(value: string) {
  return value.replace(/\r\n?/g, "\n").normalize("NFC");
}

function isVolatileMetadataKey(key: string) {
  const normalized = key.toLowerCase();
  return ["createdat", "updatedat", "importedat", "publishedat", "runtimetimestamp", "timestamp"].includes(normalized);
}

export function stripNonBehaviorMetadata(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(item => stripNonBehaviorMetadata(item));
  if (!value || typeof value !== "object" || value instanceof Date) return value;
    return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([key]) => !isVolatileMetadataKey(key))
      .map(([key, item]) => [key, stripNonBehaviorMetadata(item)])
  );
}

export function buildBusinessBrainSnapshot(input: BusinessBrainBehaviorInput, provenance: unknown): BusinessBrainSnapshot {
  const behavior = canonicalize({
    domain: input.domain,
    runtimePolicyKey: input.runtimePolicyKey,
    runtimeEngineVersion: input.runtimeEngineVersion,
    config: stripNonBehaviorMetadata(input.config ?? {}),
    rules: stripNonBehaviorMetadata(input.rules ?? {}),
    knowledge: stableSort((input.knowledge ?? []).map(item => ({
      type: item.type.toLowerCase(),
      contentHash: item.contentHash,
      normalizedText: normalizeText(item.normalizedText)
    }))),
    arsenal: stableSort((input.arsenal ?? []).map(item => ({
      key: item.key,
      title: normalizeText(item.title),
      category: item.category,
      description: normalizeText(item.description),
      script: normalizeText(item.script),
      content: stripNonBehaviorMetadata(item.content ?? {})
    }))),
    replyPhrases: stableSort((input.replyPhrases ?? []).map(item => ({
      key: item.key,
      title: normalizeText(item.title),
      content: normalizeText(item.content)
    }))),
    modelRuntime: stripNonBehaviorMetadata(input.modelRuntime ?? { adapter: "local-rules" })
  });

  return {
    snapshotSchemaVersion: "marketclaw-business-brain/v1",
    productionBinding: {
      enterpriseId: input.productionBinding.enterpriseId,
      businessPackId: input.productionBinding.businessPackId
    },
    behavior,
    provenance: canonicalize(provenance)
  };
}

export function hashBusinessBrainSnapshot(snapshot: Pick<BusinessBrainSnapshot, "snapshotSchemaVersion" | "productionBinding" | "behavior">) {
  return hashCanonical({
    snapshotSchemaVersion: snapshot.snapshotSchemaVersion,
    productionBinding: snapshot.productionBinding,
    behavior: snapshot.behavior
  });
}
