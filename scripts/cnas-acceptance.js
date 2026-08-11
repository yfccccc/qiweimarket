const { PrismaClient } = require("@prisma/client");
const { businessPackId, documents: payloadDocuments, replies: payloadReplies, customers, testCustomers } = require("../lib/cnas/cnas-business-assets");
const { loadBusinessPack } = require("../lib/business-pack-loader");

const prisma = new PrismaClient();
async function main() {
  const source = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "scripts", "load-cnas-business-pack.js"), "utf8");
  if (!source.includes("loadBusinessPack(prisma, cnasPayload)")) throw new Error("CNAS 装载脚本未使用通用 BusinessPack 装载器");
  const dryShape = { businessPackId, documents: payloadDocuments.length, replies: payloadReplies.length, customers: customers.length };
  if (dryShape.documents !== 8 || dryShape.replies !== 9 || dryShape.customers < 1) throw new Error("CNAS 载荷数量不符合基线");
  if (typeof loadBusinessPack !== "function") throw new Error("通用 BusinessPack 装载器不可用");
  const pack = await prisma.businessPack.findUnique({ where: { id: businessPackId } });
  const documents = await prisma.arsenalItem.count({ where: { businessPackId, id: { in: payloadDocuments.map(item => item.id) } } });
  const replies = await prisma.replyPhrase.count({ where: { businessPackId } });
  const leads = await prisma.customer.findMany({ where: { id: { in: ["lead-001", ...testCustomers.map(item => item.id)] } }, orderBy: { id: "asc" } });
  const lead = leads.find(item => item.id === "lead-001");
  const testLead = leads.find(item => item.id === "lead-002");
  const foreignLeak = await prisma.arsenalItem.count({ where: { businessPackId: { not: businessPackId }, title: { contains: "CNAS" } } });
  const customerPackLeakage = await prisma.customer.count({ where: { id: { in: ["lead-001", "lead-002"] }, businessPackId: { not: businessPackId } } });
  const result = { businessPack: Boolean(pack), documents, replies, leadBound: lead?.businessPackId === businessPackId, testLeadBound: testLead?.businessPackId === businessPackId && testLead.name.startsWith("测试客户"), cnasLeadDataFound: Boolean(lead), cnasTestLeadDataFound: Boolean(testLead), crossBusinessPackLeakage: foreignLeak + customerPackLeakage };
  console.log(JSON.stringify(result));
  if (!result.businessPack || documents !== 8 || replies !== 9 || !result.leadBound || !result.testLeadBound || result.crossBusinessPackLeakage !== 0) process.exitCode = 1;
}
main().finally(() => prisma.$disconnect());
