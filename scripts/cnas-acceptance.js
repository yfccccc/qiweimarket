const { PrismaClient } = require("@prisma/client");
const { businessPackId, documents: payloadDocuments, replies: payloadReplies, customers } = require("../lib/cnas/cnas-business-assets");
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
  const lead = await prisma.customer.findUnique({ where: { id: "lead-001" } });
  const foreignLeak = await prisma.arsenalItem.count({ where: { businessPackId: { not: businessPackId }, title: { contains: "CNAS" } } });
  const result = { businessPack: Boolean(pack), documents, replies, leadBound: lead?.businessPackId === businessPackId, cnasLeadDataFound: Boolean(lead), crossBusinessPackLeakage: foreignLeak };
  console.log(JSON.stringify(result));
  if (!result.businessPack || documents !== 8 || replies !== 9 || !result.leadBound || foreignLeak !== 0) process.exitCode = 1;
}
main().finally(() => prisma.$disconnect());
