import { createHash } from "node:crypto";
import { lstat, readFile, readdir, realpath, stat } from "node:fs/promises";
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
    root: path.resolve(/* turbopackIgnore: true */ environment.ARENA_KNOWLEDGE_STORAGE_ROOT || ".local-arena-knowledge"),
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

export type PreparedKnowledgeSource = {
  fileName: string;
  storageRef: string;
  type: ThinSliceKnowledgeType;
  fileSizeBytes: number;
  normalizedText: string;
  contentHash: string;
  readOnly: true;
};

function isWithinRoot(root: string, target: string) {
  const relative = path.relative(root, target);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

function normalizeKnowledgeText(value: string) {
  return value.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").normalize("NFC");
}

function assertTextOnly(value: string) {
  if (value.includes("\0") || /[\u0001-\u0008\u000B\u000C\u000E-\u001F]/u.test(value)) {
    throw new Error("Knowledge file appears to be binary");
  }
}

export async function readControlledKnowledgeFile(
  storageRef: string,
  policy = createLocalKnowledgeStoragePolicy()
): Promise<PreparedKnowledgeSource> {
  const descriptor = validateKnowledgeDescriptor({ fileName: path.basename(storageRef), fileSizeBytes: 0, storageRef }, policy);
  const root = await realpath(policy.root);
  const lexicalTarget = path.resolve(root, storageRef);
  if (!isWithinRoot(root, lexicalTarget)) throw new Error("Knowledge path escapes the controlled root");
  const linkInfo = await lstat(lexicalTarget);
  if (linkInfo.isSymbolicLink()) throw new Error("Knowledge symlinks are forbidden");
  const resolvedTarget = await realpath(lexicalTarget);
  if (!isWithinRoot(root, resolvedTarget)) throw new Error("Knowledge symlink escapes the controlled root");
  const fileInfo = await stat(resolvedTarget);
  if (!fileInfo.isFile()) throw new Error("Knowledge source must be a regular file");
  validateKnowledgeDescriptor({ fileName: path.basename(storageRef), fileSizeBytes: fileInfo.size, storageRef }, policy);
  const bytes = await readFile(resolvedTarget);
  if (bytes.length > policy.maxFileBytes) throw new Error(`Knowledge file exceeds configured ${policy.maxFileBytes} byte limit`);
  let decoded: string;
  try {
    decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Error("Knowledge file must be valid UTF-8 text");
  }
  assertTextOnly(decoded);
  const normalizedText = normalizeKnowledgeText(decoded);
  return {
    fileName: path.basename(storageRef),
    storageRef,
    type: descriptor.type,
    fileSizeBytes: fileInfo.size,
    normalizedText,
    contentHash: createHash("sha256").update(normalizedText, "utf8").digest("hex"),
    readOnly: true
  };
}

export type ControlledKnowledgeListingItem = PreparedKnowledgeSource & {
  preview: string;
};

export async function listControlledKnowledgeFiles(
  policy = createLocalKnowledgeStoragePolicy()
): Promise<ControlledKnowledgeListingItem[]> {
  const root = await realpath(policy.root);
  const discovered: string[] = [];

  async function walk(relativeDirectory: string) {
    const directory = path.resolve(root, relativeDirectory);
    if (!isWithinRoot(root, directory)) throw new Error("Knowledge listing escaped the controlled root");
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const storageRef = path.join(relativeDirectory, entry.name).replace(/\\/g, "/");
      const lexicalTarget = path.resolve(root, storageRef);
      if (!isWithinRoot(root, lexicalTarget)) continue;
      const info = await lstat(lexicalTarget);
      if (info.isSymbolicLink()) continue;
      if (info.isDirectory()) {
        await walk(storageRef);
        continue;
      }
      if (!info.isFile()) continue;
      const extension = path.extname(entry.name).slice(1).toLowerCase();
      if (!policy.allowedTypes.includes(extension as ThinSliceKnowledgeType)) continue;
      discovered.push(storageRef);
    }
  }

  await walk("");
  const items: ControlledKnowledgeListingItem[] = [];
  for (const storageRef of discovered.sort()) {
    try {
      const prepared = await readControlledKnowledgeFile(storageRef, policy);
      items.push({ ...prepared, preview: prepared.normalizedText.slice(0, 800) });
    } catch {
      // A file that cannot satisfy the trusted storage contract is not surfaced.
    }
  }
  return items;
}
