const assert = require("node:assert/strict");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { PrismaClient } = require("@prisma/client");
const loaderPath = process.env.MARKETCLAW_TYPESCRIPT_LOADER || path.join(__dirname, "typescript-module-loader.js");
const { loadTypescriptModule } = require(loaderPath);

const root = path.resolve(__dirname, "..");
const sourcePath = process.env.MARKETCLAW_KNOWLEDGE_SOURCE || path.join(root, "lib", "knowledge", "knowledge-mvp.ts");
const knowledge = loadTypescriptModule(sourcePath);
const prisma = new PrismaClient();
const suffix = randomUUID().replace(/-/g, "").slice(0, 12);
const tenantA = `QA_KNOWLEDGE_A_${suffix}`;
const tenantB = `QA_KNOWLEDGE_B_${suffix}`;
const sample = "原配精材采用三阶九法：\n一阶选材、二阶稳定、三阶精配。";

(async () => {
  process.env.MARKETCLAW_KNOWLEDGE_MVP_ENABLED = "true";
  await prisma.enterprise.createMany({ data: [{ id: tenantA, name: "知识库验收企业A" }, { id: tenantB, name: "知识库验收企业B" }] });
  const prepared = knowledge.prepareKnowledgeSource({ name: "原配精材工艺介绍", bytes: new TextEncoder().encode(sample), fileName: "yuanpei.md" });
  const inserted = await knowledge.createKnowledgeSource(prisma, tenantA, prepared);
  const stored = await prisma.knowledgeSource.findUnique({ where: { id: inserted.id } });
  assert.equal(stored.enterpriseId, tenantA);
  assert.equal(stored.normalizedText, sample);
  assert.equal(stored.lifecycle, "imported");
  assert.equal(stored.contentHash, prepared.contentHash);
  assert.equal(stored.storageRef, prepared.storageRef);
  const citations = await knowledge.retrieveKnowledgeSources(prisma, tenantA, "你们原木板材为什么稳定？");
  assert.equal(citations.length, 1);
  assert.equal(citations[0].name, "原配精材工艺介绍");
  assert.equal(citations[0].location, "第2段");
  await knowledge.createKnowledgeSource(prisma, tenantB, knowledge.prepareKnowledgeSource({ name: "企业B私有资料", text: "北辰企业采用五步恒温工艺。" }));
  assert.equal((await knowledge.retrieveKnowledgeSources(prisma, tenantA, "北辰企业如何恒温？")).length, 0);
  assert.equal((await knowledge.retrieveKnowledgeSources(prisma, tenantB, "北辰企业如何恒温？")).length, 1);
  await assert.rejects(() => knowledge.createKnowledgeSource(prisma, tenantA, prepared), /内容相同/);
  console.log(JSON.stringify({ status: "PASS", database: "POSTGRESQL_QA", upload: "PASS", insert: "PASS", retrieval: "PASS", tenantIsolation: "PASS", duplicateRejection: "PASS" }, null, 2));
})().finally(async () => {
  await prisma.knowledgeSource.deleteMany({ where: { enterpriseId: { in: [tenantA, tenantB] } } }).catch(() => undefined);
  await prisma.project.deleteMany({ where: { enterpriseId: { in: [tenantA, tenantB] } } }).catch(() => undefined);
  await prisma.enterprise.deleteMany({ where: { id: { in: [tenantA, tenantB] } } }).catch(() => undefined);
  await prisma.$disconnect();
}).catch(error => {
  console.error(error);
  process.exit(1);
});
