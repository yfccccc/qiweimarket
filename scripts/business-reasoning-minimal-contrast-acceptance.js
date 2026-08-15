const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");
const root = path.resolve(__dirname, "..");
const store = loadTypescriptModule(path.join(root, "lib/battle-store.ts"), {
  "@/lib/prisma": { prisma: {} },
  "@/lib/ai/dify-adapter": { runDifyAdvisorEntrypoint: async input => ({ analysis: input.localAnalysis }) }
});

const pairs = [
  ["quality_frequency", "这次运输有一处轻微划伤，已经记录。", "后来不合作，第一个原因是返工了几次，第二个是磕碰划伤特别多。", "QUALITY_RECURRENCE"],
  ["deadline_rigidity", "交付时间可以灵活安排，目前没有固定日期。", "项目月底必须交付，但前置确认已经拖了三天。", "DEADLINE_BUFFER"],
  ["margin_constraint", "这是一份普通产品说明，没有价格条件。", "报价是否可行取决于能不能留下合作方需要的利润空间。", "MARGIN_VIABILITY"],
  ["organization_state", "负责人已经明确并开始正常确认需求。", "对方公司正在重组，新的负责人还没有确定。", "ORG_CHANGE"],
  ["segment_fit", "大型客户有稳定预算，当前供货价格在他的销售区间内。", "小工厂的终端售价几乎等于我们的出厂价，根本没有销售空间。", "SEGMENT_ECONOMICS"],
  ["service_load", "标准订单按自助流程完成，后续不需要额外服务。", "零售小单金额很低，却要持续几个月服务，投入跟大单差不多。", "SERVICE_ECONOMICS"],
  ["commitment_boundary", "符合验收条件时按正式条款处理，例外另行确认。", "客户问能不能保证，我说百分之百保证，还说拿个人名誉担保。", "COMMITMENT_EXPOSURE"],
  ["attendance_confidence", "核心客户已经书面确认参加活动。", "每一场能邀请到场的对象，我的把握都不是很大。", "ATTENDANCE_FORECAST"],
  ["funnel_gap", "现有客户均已完成下单，没有待转化线索。", "不少客户已经接触并了解产品，但不下单的人仍占多数。", "CONVERSION_FUNNEL"],
  ["procurement_mismatch", "客户接受按当前供给形态采购，条件已经匹配。", "客户只做成品采购，我们不具备这个条件，价格也偏高。", "PROCUREMENT_FIT"],
  ["proof_continuity", "客户只要一张现有产品照片作参考。", "客户需要每天拍摄过程照片，最后形成完整PPT证据链。", "PROOF_CHAIN"],
  ["channel_mix", "目前线索都来自同一个稳定渠道。", "线索有展会来的、有推荐的，也有销售自己跑的。", "CHANNEL_MIX"]
];

const customer = { id: "reasoning-contrast", name: "已消费对照对象", contact: "", enterprise: "", stage: "new", coreNeed: "", obstacle: "", stakeholderRead: "", lastCommunication: "", risk: "", opportunity: "", nextAction: "", nextFollowUpAt: "" };

function reason(input) {
  const signals = store.analyzeSalesSignals(input);
  return store.analyzeCommunication(customer, input, [], [], signals, "sales").businessReasoning;
}
const results = pairs.map(([id, control, treatment, expectedTreatmentMechanism]) => {
  const left = reason(control);
  const right = reason(treatment);
  const pass = right.mechanism === expectedTreatmentMechanism && left.mechanism !== right.mechanism
    && left.decisionPoint !== right.decisionPoint && left.nextBestAction !== right.nextBestAction
    && ["ADEQUATE", "STRONG"].includes(right.quality.reasoningQuality);
  return { id, controlMechanism: left.mechanism, treatmentMechanism: right.mechanism,
    controlQuality: left.quality.reasoningQuality, treatmentQuality: right.quality.reasoningQuality,
    decisionChanged: left.decisionPoint !== right.decisionPoint,
    actionChanged: left.nextBestAction !== right.nextBestAction, pass };
});
const report = { status: results.every(item => item.pass) ? "PASS" : "FAIL",
  classification: "CONSUMED_BUSINESS_REASONING_MINIMAL_CONTRAST", zeroShotEligible: false, fresh: false,
  pairCount: results.length, passRate: Number((results.filter(item => item.pass).length * 100 / results.length).toFixed(2)),
  failedPairs: results.filter(item => !item.pass), results };
console.log(JSON.stringify(report, null, 2));
if (report.status !== "PASS") throw new Error("Business reasoning minimal contrast acceptance failed");
