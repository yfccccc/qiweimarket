const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

const customers = [
  ["customer-new", "苏州衡准检测中心", "张主任", "new", "判断已有 CMA 基础时是否适合启动 CNAS。", "人员授权、设备校准和体系运行记录还没有核清。", "质量负责人先收集信息，老板需要看到风险和投入判断。", "刚进入企业微信，询问 CNAS 与 CMA 的区别以及启动条件。", "容易过早承诺周期或通过结果。", "客户已有基础资质，适合先做轻量自查。", "发送申请条件自查表，约一次基础信息确认。"],
  ["customer-deep", "广州华测第三方检测公司", "王经理", "deep_following", "向老板汇报周期、费用和风险。", "申请范围和资料成熟度还没有统一口径。", "实验室主任推动，老板关注投入产出。", "客户追问从准备到现场评审大概多久、费用如何变化。", "固定报价或固定周期会误导客户。", "客户意向高，适合推进正式评估会。", "发送流程周期说明和风险点说明。"],
  ["customer-risk", "北京高校分析测试中心", "陈老师", "risk_or_stalled", "内部确认前想降低现场评审风险。", "资料准备完整性和内部决策时间不确定。", "运营经理负责推进，实验室主任和学校内部审批会影响节奏。", "客户看过初步方案，担心资料不完整影响现场评审。", "进入方案阶段但决策链条偏长。", "若资料清单对齐，可以推动内部汇报。", "发送资料清单和服务推进计划，确认内部汇报时间。"]
];

async function main() {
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
  for (const [id, name, contact, stage, coreNeed, obstacle, stakeholderRead, lastCommunication, risk, opportunity, nextAction] of customers) {
    await prisma.customer.upsert({
      where: { id },
      update: { name, contact, stage, coreNeed, obstacle, stakeholderRead, lastCommunication, risk, opportunity, nextAction },
      create: { id, enterpriseId: enterprise.id, businessPackId: businessPack.id, name, contact, stage, coreNeed, obstacle, stakeholderRead, lastCommunication, risk, opportunity, nextAction }
    });
  }
  const arsenal = [
    ["arsenal-conditions", "CNAS 申请条件自查表", "new", "核对人员、设备、方法、环境、体系运行记录。", "先用这份自查表把基础条件看清楚，再判断是否适合启动。"],
    ["arsenal-process", "CNAS 流程与周期说明", "deep_following", "解释准备、申请、评审和整改验证的关键步骤。", "周期要结合范围、资料完整度和整改效率一起判断。"],
    ["arsenal-risk", "CNAS 常见风险点说明", "risk_or_stalled", "梳理人员能力、校准记录、方法验证和内审管理评审卡点。", "这份资料用于提前排查风险，不是制造焦虑。"]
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
}

main().finally(() => prisma.$disconnect());
