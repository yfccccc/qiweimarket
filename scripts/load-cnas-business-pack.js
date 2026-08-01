const { PrismaClient } = require("@prisma/client");
const { businessPackId, documents, replies } = require("../lib/cnas/cnas-business-assets");
const prisma = new PrismaClient();

async function main() {
  const enterprise = await prisma.enterprise.findUniqueOrThrow({ where: { id: "enterprise-local" } });
  await prisma.businessPack.upsert({ where: { id: businessPackId }, update: { name: "CNAS认可咨询", enabled: true }, create: { id: businessPackId, enterpriseId: enterprise.id, name: "CNAS认可咨询" } });
  await prisma.arsenalItem.updateMany({ where: { id: { in: ["arsenal-conditions", "arsenal-process", "arsenal-risk"] } }, data: { businessPackId } });
  await prisma.customer.upsert({
    where: { id: "lead-001" },
    update: { businessPackId },
    create: { id: "lead-001", enterpriseId: enterprise.id, businessPackId, name: "苏州衡准医疗器械检测中心", contact: "张总 / 质量负责人", stage: "deep_following", coreNeed: "已有 CMA，评估部分检测项目推进 CNAS 的启动条件", obstacle: "人员授权、设备校准、方法验证、体系运行记录和资料完整度待核对", stakeholderRead: "质量负责人推进，需实验室主任和决策人参与正式评估", lastCommunication: "客户询问 CNAS 与 CMA 区别、周期、费用、风险和当前启动时机。", risk: "不得在基础未确认前承诺周期、费用或结果", opportunity: "客户意向明确且愿意补充资料", nextAction: "发送自查表、基础条件评估表和前期资料清单，预约正式评估" }
  });
  for (const [id, title, category, description, script] of documents) {
    await prisma.arsenalItem.upsert({ where: { id }, update: { businessPackId, title, category, description, script, contentJson: JSON.stringify({ source: "historical-cnas-material-document" }), status: "published" }, create: { id, enterpriseId: enterprise.id, businessPackId, title, category, description, script, contentJson: JSON.stringify({ source: "historical-cnas-material-document" }) } });
  }
  for (const [id, title, content] of replies) {
    await prisma.replyPhrase.upsert({ where: { id }, update: { businessPackId, title, content, enabled: true }, create: { id, enterpriseId: enterprise.id, businessPackId, title, content } });
  }
  console.log(JSON.stringify({ businessPackId, documents: documents.length, replies: replies.length, customerId: "lead-001" }));
}
main().finally(() => prisma.$disconnect());
