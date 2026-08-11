const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");
const fixture = require("./fixtures/arena/original-materials-pilot");

const root = path.resolve(__dirname, "..");
const canonical = loadTypescriptModule(path.join(root, "lib", "arena", "canonical-snapshot.ts"));
const storage = loadTypescriptModule(path.join(root, "lib", "arena", "knowledge-storage-contract.ts"));

function brainInput(overrides = {}) {
  return {
    productionBinding: { enterpriseId: "enterprise-local", businessPackId: "bp-sales-sample" },
    domain: "sales",
    runtimePolicyKey: "original-materials-sales",
    runtimeEngineVersion: "local-rules-v1",
    config: { replyModes: ["short", "standard", "detailed"], feature: { enabled: true, threshold: 2 } },
    rules: {
      forbiddenDomains: ["cnas"],
      forbiddenBusinessPackIds: ["bp-cnas-sample"],
      allowedArsenalIds: ["sales-arsenal-cost"],
      automaticExternalSend: false
    },
    knowledge: [
      { type: "txt", contentHash: "hash-b", normalizedText: "急单\r\n交付" },
      { type: "md", contentHash: "hash-a", normalizedText: "品质\n色差" }
    ],
    arsenal: [
      { key: "sales-arsenal-quality", title: "品质说明", category: "quality", description: "批次控制", script: "人工确认后使用" },
      { key: "sales-arsenal-cost", title: "成本对照", category: "cost", description: "比较总成本", script: "先核对条件" }
    ],
    replyPhrases: [{ key: "sales-reply-urgent", title: "急单", content: "先确认条件，再回复排期。" }],
    modelRuntime: { adapter: "local-rules", parameters: { temperature: 0 } },
    ...overrides
  };
}

function snapshot(input = brainInput(), provenance = {}) {
  return canonical.buildBusinessBrainSnapshot(input, {
    sourceBusinessPackId: "db-id-1",
    createdAt: "2026-08-11T00:00:00.000Z",
    updatedAt: "2026-08-11T00:00:00.000Z",
    ...provenance
  });
}

function main() {
  const first = snapshot();
  const same = snapshot(brainInput({
    config: {
      feature: { threshold: 2, enabled: true, updatedAt: "2030-01-01T00:00:00.000Z" },
      replyModes: ["short", "standard", "detailed"],
      runtimeTimestamp: "2030-01-01T00:00:00.000Z"
    },
    knowledge: [...brainInput().knowledge].reverse(),
    arsenal: [...brainInput().arsenal].reverse()
  }), {
    sourceBusinessPackId: "different-db-id",
    createdAt: "2030-01-01T00:00:00.000Z",
    updatedAt: "2030-01-02T00:00:00.000Z"
  });
  const firstHash = canonical.hashBusinessBrainSnapshot(first);
  const sameHash = canonical.hashBusinessBrainSnapshot(same);
  assert.equal(firstHash, sameHash, "key/order/metadata changes must not alter the behavior hash");

  const changedRule = snapshot(brainInput({ rules: { forbiddenDomains: ["cnas"], automaticExternalSend: true } }));
  const changedKnowledge = snapshot(brainInput({
    knowledge: [{ type: "md", contentHash: "changed", normalizedText: "新的品质规则" }]
  }));
  const changedAllowlist = snapshot(brainInput({
    rules: {
      forbiddenDomains: ["cnas"],
      forbiddenBusinessPackIds: [],
      allowedArsenalIds: ["sales-arsenal-quality"],
      automaticExternalSend: false
    }
  }));
  const changedAssetKey = snapshot(brainInput({
    replyPhrases: [{ key: "sales-reply-different", title: "急单", content: "先确认条件，再回复排期。" }]
  }));
  assert.notEqual(canonical.hashBusinessBrainSnapshot(changedRule), firstHash, "business rule change must alter hash");
  assert.notEqual(canonical.hashBusinessBrainSnapshot(changedKnowledge), firstHash, "knowledge change must alter hash");
  assert.notEqual(canonical.hashBusinessBrainSnapshot(changedAllowlist), firstHash, "behavior allowlist IDs must alter hash");
  assert.notEqual(canonical.hashBusinessBrainSnapshot(changedAssetKey), firstHash, "asset binding keys must alter hash");
  const changedProductionBinding = snapshot(brainInput({
    productionBinding: { enterpriseId: "enterprise-local", businessPackId: "bp-cnas-sample" }
  }));
  assert.notEqual(canonical.hashBusinessBrainSnapshot(changedProductionBinding), firstHash, "production binding change must alter Release hash");
  assert.equal(canonical.hashCanonical({ b: 2, a: 1 }), canonical.hashCanonical({ a: 1, b: 2 }));

  const policy = storage.createLocalKnowledgeStoragePolicy({
    ARENA_KNOWLEDGE_STORAGE_ROOT: path.join(root, ".local-arena-knowledge"),
    ARENA_KNOWLEDGE_MAX_FILE_BYTES: String(5 * 1024 * 1024)
  });
  assert.equal(policy.adapter, "local-controlled-read-only");
  assert.equal(policy.maxFileBytes, 5 * 1024 * 1024);
  assert.deepEqual(policy.allowedTypes, ["md", "txt"]);
  assert.equal(storage.validateKnowledgeDescriptor({ fileName: "fixture.md", fileSizeBytes: 10, storageRef: "fixture.md" }, policy).readOnly, true);
  assert.throws(() => storage.validateKnowledgeDescriptor({ fileName: "fixture.pdf", fileSizeBytes: 10, storageRef: "fixture.pdf" }, policy), /only supports/);
  assert.throws(() => storage.validateKnowledgeDescriptor({ fileName: "fixture.txt", fileSizeBytes: policy.maxFileBytes + 1, storageRef: "fixture.txt" }, policy), /exceeds/);
  assert.throws(() => storage.validateKnowledgeDescriptor({ fileName: "fixture.txt", fileSizeBytes: 10, storageRef: "..\\escape.txt" }, policy), /controlled relative path/);

  const pilot = fixture.createOriginalMaterialsPilotFixture();
  assert.equal(pilot.syntheticOnly, true);
  assert.equal(pilot.knowledge.length, 2);
  assert.equal(pilot.cases.length, 10);
  assert.deepEqual(pilot.cases.map(item => item.id), [...new Set(pilot.cases.map(item => item.id))]);
  assert.equal(JSON.stringify(pilot.cases).includes("customerId"), false, "synthetic cases must not carry a real Customer id");
  assert.equal(JSON.stringify(pilot).includes("sales-lead-001"), false);
  assert.equal(JSON.stringify(pilot).includes("lead-001"), false);
  const previousNodeEnv = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = "production";
    assert.throws(() => fixture.createOriginalMaterialsPilotFixture(), /forbidden in production/);
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
  }
  for (const item of pilot.knowledge) {
    const stats = fs.statSync(item.sourcePath);
    assert.ok(stats.isFile());
    assert.ok(stats.size <= policy.maxFileBytes);
    storage.validateKnowledgeDescriptor({ fileName: item.name, fileSizeBytes: stats.size, storageRef: item.storageRef }, policy);
  }
  const seedSource = fs.readFileSync(path.join(root, "prisma", "seed.js"), "utf8");
  assert.equal(seedSource.includes("original-materials-pilot"), false, "production/local seed must not auto-load the Arena pilot");

  console.log(JSON.stringify({
    status: "PASS",
    snapshotDeterminism: true,
    behaviorMutationChangesHash: true,
    metadataMutationPreservesHash: true,
    knowledgeAdapter: policy.adapter,
    knowledgeTypes: policy.allowedTypes,
    maxFileBytes: policy.maxFileBytes,
    syntheticCaseCount: pilot.cases.length,
    productionFixtureGuard: true
  }));
}

main();
