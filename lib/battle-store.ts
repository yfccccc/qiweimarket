import type { AdvisorAnalysis, ArsenalItem, BattleRecord, BattleState, Customer } from "@/lib/types";

const customers: Customer[] = [
  {
    id: "customer-new",
    name: "苏州衡准检测中心",
    contact: "张主任",
    enterprise: "本地验收企业",
    stage: "new",
    coreNeed: "判断已有 CMA 基础时是否适合启动 CNAS。",
    obstacle: "人员授权、设备校准和体系运行记录还没有核清。",
    stakeholderRead: "质量负责人先收集信息，老板需要看到风险和投入判断。",
    lastCommunication: "刚进入企业微信，询问 CNAS 与 CMA 的区别以及启动条件。",
    risk: "容易过早承诺周期或通过结果。",
    opportunity: "客户已有基础资质，适合先做轻量自查。",
    nextAction: "发送申请条件自查表，约一次基础信息确认。",
    nextFollowUpAt: "2026-08-02 10:00"
  },
  {
    id: "customer-deep",
    name: "广州华测第三方检测公司",
    contact: "王经理",
    enterprise: "本地验收企业",
    stage: "deep_following",
    coreNeed: "向老板汇报周期、费用和风险。",
    obstacle: "申请范围和资料成熟度还没有统一口径。",
    stakeholderRead: "实验室主任推动，老板关注投入产出。",
    lastCommunication: "客户追问从准备到现场评审大概多久、费用如何变化。",
    risk: "固定报价或固定周期会误导客户。",
    opportunity: "客户意向高，适合推进正式评估会。",
    nextAction: "发送流程周期说明和风险点说明。",
    nextFollowUpAt: "2026-08-02 15:30"
  },
  {
    id: "customer-risk",
    name: "北京高校分析测试中心",
    contact: "陈老师",
    enterprise: "本地验收企业",
    stage: "risk_or_stalled",
    coreNeed: "内部确认前想降低现场评审风险。",
    obstacle: "资料准备完整性和内部决策时间不确定。",
    stakeholderRead: "运营经理负责推进，实验室主任和学校内部审批会影响节奏。",
    lastCommunication: "客户看过初步方案，担心资料不完整影响现场评审。",
    risk: "进入方案阶段但决策链条偏长。",
    opportunity: "若资料清单对齐，可以推动内部汇报。",
    nextAction: "发送资料清单和服务推进计划，确认内部汇报时间。",
    nextFollowUpAt: "2026-08-03 09:30"
  }
];

const arsenal: ArsenalItem[] = [
  {
    id: "arsenal-conditions",
    title: "CNAS 申请条件自查表",
    category: "申请条件",
    description: "核对人员、设备、方法、环境、体系运行记录。",
    script: "先用这份自查表把基础条件看清楚，再判断是否适合启动。",
    stage: "new"
  },
  {
    id: "arsenal-process",
    title: "CNAS 流程与周期说明",
    category: "流程周期",
    description: "解释准备、申请、评审和整改验证的关键步骤。",
    script: "周期要结合范围、资料完整度和整改效率一起判断。",
    stage: "deep_following"
  },
  {
    id: "arsenal-risk",
    title: "CNAS 常见风险点说明",
    category: "风险说明",
    description: "梳理人员能力、校准记录、方法验证和内审管理评审卡点。",
    script: "这份资料用于提前排查风险，不是制造焦虑。",
    stage: "risk_or_stalled"
  }
];

let records: BattleRecord[] = [];

export function getInitialBattleState(): BattleState {
  return { customers, arsenal, records };
}

export function analyzeCommunication(customer: Customer, communication: string): AdvisorAnalysis {
  const matched = arsenal.filter(item => item.stage === customer.stage).map(item => item.id);
  return {
    summary: communication || customer.lastCommunication,
    realNeed: customer.coreNeed,
    relationshipRead: customer.stakeholderRead,
    cooperationStage: customer.stage,
    possibility: customer.stage === "new" ? "需要先补齐信息" : customer.stage === "deep_following" ? "有明确推进机会" : "需要先降低决策风险",
    risks: [customer.risk, "所有回复必须人工确认后再使用。"],
    strategy: customer.nextAction,
    recommendedReply: `您好，关于“${customer.coreNeed}”，建议先不要直接下结论。我们可以基于当前资料和沟通记录，先确认关键条件、主要风险和下一步动作，再决定是否进入正式评估。`,
    recommendedAction: customer.nextAction,
    recommendedArsenalIds: matched.length ? matched : [arsenal[0].id]
  };
}

export function saveBattleRecord(input: {
  customerId: string;
  operator: string;
  originalCommunication: string;
  finalReply: string;
  arsenalIds: string[];
  actionTaken: string;
  nextAction: string;
  followUpAt: string;
}) {
  const customer = customers.find(item => item.id === input.customerId);
  if (!customer) throw new Error("客户不存在");
  const analysis = analyzeCommunication(customer, input.originalCommunication);
  const record: BattleRecord = {
    id: `record-${Date.now()}`,
    customerId: customer.id,
    operator: input.operator,
    originalCommunication: input.originalCommunication,
    analysis,
    finalReply: input.finalReply,
    arsenalIds: input.arsenalIds,
    actionTaken: input.actionTaken,
    nextAction: input.nextAction,
    followUpAt: input.followUpAt,
    createdAt: new Date().toISOString()
  };
  records = [record, ...records];
  customer.lastCommunication = input.originalCommunication;
  customer.nextAction = input.nextAction;
  customer.nextFollowUpAt = input.followUpAt;
  return record;
}

export function resetRecordsForTest() {
  records = [];
}
