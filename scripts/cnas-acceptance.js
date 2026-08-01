const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();
async function main() {
  const pack = await prisma.businessPack.findUnique({ where: { id: "bp-cnas-sample" } });
  const documents = await prisma.arsenalItem.count({ where: { businessPackId: "bp-cnas-sample", id: { in: ["mat-001", "mat-002", "mat-003", "mat-004", "mat-005", "mat-006", "mat-007", "mat-008"] } } });
  const replies = await prisma.replyPhrase.count({ where: { businessPackId: "bp-cnas-sample" } });
  const lead = await prisma.customer.findUnique({ where: { id: "lead-001" } });
  const foreignLeak = await prisma.arsenalItem.count({ where: { businessPackId: { not: "bp-cnas-sample" }, title: { contains: "CNAS" } } });
  const result = { businessPack: Boolean(pack), documents, replies, leadBound: lead?.businessPackId === "bp-cnas-sample", crossBusinessPackLeakage: foreignLeak };
  console.log(JSON.stringify(result));
  if (!result.businessPack || documents !== 8 || replies !== 9 || !result.leadBound || foreignLeak !== 0) process.exitCode = 1;
}
main().finally(() => prisma.$disconnect());
