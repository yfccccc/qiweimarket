const { PrismaClient } = require("@prisma/client");
const cnasPayload = require("../lib/cnas/cnas-business-assets");
const { loadBusinessPack } = require("../lib/business-pack-loader");
const { assertLocalTestFixtureTarget, loadCnasTestFixtures } = require("./cnas-test-fixtures");
const { loadSalesTestFixtures } = require("./sales-test-fixtures");

const prisma = new PrismaClient();

const customers = [
  ["customer-new", "苏州青禾制造", "张主任", "new", "判断是否值得启动采购评估。", "预算、使用场景和内部决策人还没有核清。", "业务负责人先收集信息，老板需要看到风险和投入判断。", "刚进入企业微信，询问产品能解决什么问题以及启动条件。", "容易过早承诺周期或结果。", "客户已有明确痛点，适合先做轻量自查。", "发送需求自查表，约一次基础信息确认。"],
  ["customer-deep", "广州云衡科技", "王经理", "deep_following", "向老板汇报周期、费用和风险。", "采购范围和资料成熟度还没有统一口径。", "项目负责人推动，老板关注投入产出。", "客户追问从试用到采购大概多久、费用如何变化。", "固定报价或固定周期会误导客户。", "客户意向高，适合推进正式评估会。", "发送流程周期说明和风险点说明。"],
  ["customer-risk", "北京启明研究中心", "陈老师", "risk_or_stalled", "内部确认前想降低项目推进风险。", "资料准备完整性和内部决策时间不确定。", "运营经理负责推进，内部审批会影响节奏。", "客户看过初步方案，担心资料不完整影响推进。", "进入方案阶段但决策链条偏长。", "若资料清单对齐，可以推动内部汇报。", "发送资料清单和服务推进计划，确认内部汇报时间。"]
];

async function main() {
  assertLocalTestFixtureTarget();
  const enterprise = await prisma.enterprise.upsert({
    where: { id: "enterprise-local" },
    update: { name: "本地验收企业" },
    create: { id: "enterprise-local", name: "本地验收企业" }
  });
  const businessPack = await prisma.businessPack.upsert({
    where: { id: "bp-local-default" },
    update: { name: "默认业务包", enabled: true },
    create: { id: "bp-local-default", enterpriseId: enterprise.id, name: "默认业务包" }
  });
  await prisma.user.upsert({
    where: { email: "sales@marketclaw.local" },
    update: { name: "本地销售", enabled: true },
    create: { id: "user-local-sales", enterpriseId: enterprise.id, name: "本地销售", email: "sales@marketclaw.local", role: "sales" }
  });
  for (const identity of [
    { id: "user-test-sales", email: "test-sales@marketclaw.local", name: "test-sales", role: "sales" },
    { id: "user-test-admin", email: "test-admin@marketclaw.local", name: "test-admin", role: "admin" }
  ]) {
    await prisma.user.upsert({
      where: { email: identity.email },
      update: { name: identity.name, role: identity.role, enabled: true, enterpriseId: enterprise.id },
      create: { ...identity, enterpriseId: enterprise.id, enabled: true }
    });
  }
  for (const [id, name, contact, stage, coreNeed, obstacle, stakeholderRead, lastCommunication, risk, opportunity, nextAction] of customers) {
    await prisma.customer.upsert({
      where: { id },
      update: { name, contact, stage, coreNeed, obstacle, stakeholderRead, lastCommunication, risk, opportunity, nextAction },
      create: { id, enterpriseId: enterprise.id, businessPackId: businessPack.id, name, contact, stage, coreNeed, obstacle, stakeholderRead, lastCommunication, risk, opportunity, nextAction }
    });
  }
  const arsenal = [
    ["arsenal-conditions", "需求启动条件自查表", "new", "核对场景、预算、决策链和当前业务基础。", "先用这份自查表把基础条件看清楚，再判断是否适合启动。"],
    ["arsenal-process", "采购流程与周期说明", "deep_following", "解释准备、评估、试用、复盘和采购确认的关键步骤。", "周期要结合范围、资料完整度和决策效率一起判断。"],
    ["arsenal-risk", "项目推进常见风险点说明", "risk_or_stalled", "梳理预算、决策、资料、预期和内部协同风险。", "这份资料用于提前排查风险，不是制造焦虑。"]
  ];
  for (const [id, title, category, description, script] of arsenal) {
    await prisma.arsenalItem.upsert({ where: { id }, update: { title, category, description, script, status: "published" }, create: { id, enterpriseId: enterprise.id, businessPackId: businessPack.id, title, category, description, script } });
  }
  await prisma.replyPhrase.upsert({ where: { id: "phrase-first-contact" }, update: { title: "首次沟通", content: "先确认基础条件，再给出适合当前阶段的建议。", enabled: true }, create: { id: "phrase-first-contact", enterpriseId: enterprise.id, businessPackId: businessPack.id, title: "首次沟通", content: "先确认基础条件，再给出适合当前阶段的建议。" } });
  for (const [value, label] of [["new", "新客户"], ["deep_following", "持续推进"], ["risk_or_stalled", "风险或停滞"]]) {
    await prisma.stageOption.upsert({ where: { enterpriseId_value: { enterpriseId: enterprise.id, value } }, update: { label, enabled: true }, create: { enterpriseId: enterprise.id, value, label } });
  }
  for (const [value, label] of [["send_material", "发送资料"], ["schedule_review", "预约评估"], ["confirm_decision", "确认决策时间"]]) {
    await prisma.actionOption.upsert({ where: { enterpriseId_value: { enterpriseId: enterprise.id, value } }, update: { label, enabled: true }, create: { enterpriseId: enterprise.id, value, label } });
  }
  if (process.env.NODE_ENV !== "production") {
    const existingCnasPack = await prisma.businessPack.findUnique({ where: { id: cnasPayload.businessPackId }, select: { id: true } });
    if (!existingCnasPack) await loadBusinessPack(prisma, cnasPayload);
    await loadCnasTestFixtures(prisma);
    await loadSalesTestFixtures(prisma);
  }
}

main().finally(() => prisma.$disconnect());
