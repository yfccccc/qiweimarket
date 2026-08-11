import path from "node:path";

export const DEFAULT_ARENA_KNOWLEDGE_MAX_BYTES = 5 * 1024 * 1024;
export const THIN_SLICE_KNOWLEDGE_TYPES = ["md", "txt"] as const;

export type ThinSliceKnowledgeType = (typeof THIN_SLICE_KNOWLEDGE_TYPES)[number];

export type LocalKnowledgeStoragePolicy = {
  adapter: "local-controlled-read-only";
  root: string;
  maxFileBytes: number;
  allowedTypes: readonly ThinSliceKnowledgeType[];
};

export function createLocalKnowledgeStoragePolicy(environment: NodeJS.ProcessEnv = process.env): LocalKnowledgeStoragePolicy {
  const configuredLimit = Number(environment.ARENA_KNOWLEDGE_MAX_FILE_BYTES || DEFAULT_ARENA_KNOWLEDGE_MAX_BYTES);
  if (!Number.isSafeInteger(configuredLimit) || configuredLimit <= 0) {
    throw new Error("ARENA_KNOWLEDGE_MAX_FILE_BYTES must be a positive integer");
  }
  return {
    adapter: "local-controlled-read-only",
    root: path.resolve(environment.ARENA_KNOWLEDGE_STORAGE_ROOT || ".local-arena-knowledge"),
    maxFileBytes: configuredLimit,
    allowedTypes: THIN_SLICE_KNOWLEDGE_TYPES
  };
}

export function validateKnowledgeDescriptor(
  input: { fileName: string; fileSizeBytes: number; storageRef: string },
  policy = createLocalKnowledgeStoragePolicy()
) {
  const extension = path.extname(input.fileName).slice(1).toLowerCase();
  if (!policy.allowedTypes.includes(extension as ThinSliceKnowledgeType)) {
    throw new Error("Thin Slice knowledge only supports .md and .txt");
  }
  if (!Number.isSafeInteger(input.fileSizeBytes) || input.fileSizeBytes < 0 || input.fileSizeBytes > policy.maxFileBytes) {
    throw new Error(`Knowledge file exceeds configured ${policy.maxFileBytes} byte limit`);
  }
  if (!input.storageRef || path.isAbsolute(input.storageRef) || input.storageRef.split(/[\\/]+/).includes("..")) {
    throw new Error("Knowledge storageRef must be a controlled relative path");
  }
  return { type: extension as ThinSliceKnowledgeType, readOnly: true, ...input };
}
