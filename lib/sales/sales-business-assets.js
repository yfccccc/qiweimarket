const businessPackId = "bp-sales-sample";
const enterpriseId = "enterprise-local";
const name = "MarketClaw 销售验收包（本地测试）";

const customers = [
  {
    id: "sales-lead-001",
    name: "测试客户A｜苏州森合家居",
    contact: "周经理 / 采购负责人",
    stage: "deep_following",
    coreNeed: "比较自备料与供料方案的整单成本，并确认急单最快交期",
    obstacle: "对当前价格敏感，认为自备料可能更划算，同时项目时间紧",
    stakeholderRead: "采购负责人牵头，项目负责人关注交期，最终方案需人工确认成本与排期",
    lastCommunication: "价格偏高，正在比较自备料方案，项目较急并追问交期能否加快。",
    risk: "未经规格、数量、用料和排期核实，不得承诺最终价格或交期",
    opportunity: "客户需求和目标时间明确，若两套方案边界清楚可继续推进",
    nextAction: "收集规格、数量、用料方式和目标交期，人工核对两套成本与排期"
  },
  {
    id: "sales-lead-002",
    name: "测试客户B｜杭州木色家居",
    contact: "李经理 / 品质与采购负责人",
    stage: "risk_or_stalled",
    coreNeed: "确认品质稳定、批次色差可控并获得稳定交付",
    obstacle: "此前供应商出现过色差和交付不稳定，客户尚未建立信任",
    stakeholderRead: "品质负责人关注批次一致性，采购负责人关注交付保障和异常沟通",
    lastCommunication: "担心品质稳定性，之前别家材料出现过色差和交付不稳定。",
    risk: "若缺少可核对的品质与交付证明，客户不会继续推进",
    opportunity: "客户愿意通过样品或首批订单复核品质和交付能力",
    nextAction: "提供批次一致性、色差控制和交付保障资料，约定人工复核节点"
  }
];

const documents = [
  {
    id: "sales-mat-price-supply",
    title: "自备料与供料整单成本对比表.xlsx",
    category: "价格解释",
    description: "比较材料成本、损耗、适配、品质责任和进度衔接，避免只看单价。",
    script: "先确认规格、数量和用料方式，再人工核对两套方案的成本边界与风险。",
    contentJson: JSON.stringify({ source: "local-sales-acceptance-fixture", scenario: "price-self-supply" })
  },
  {
    id: "sales-mat-urgent-delivery",
    title: "急单排期确认清单.docx",
    category: "交付保障",
    description: "核对现货、生产安排、物流时间和目标交期，形成可确认的最快排期。",
    script: "急单先核条件再承诺，由销售人工确认最终排期。",
    contentJson: JSON.stringify({ source: "local-sales-acceptance-fixture", scenario: "urgent-delivery" })
  },
  {
    id: "sales-mat-quality-consistency",
    title: "批次品质与色差控制说明.pdf",
    category: "品质证明",
    description: "说明批次一致性、色差控制、留样和样板确认节点。",
    script: "针对客户过去的色差问题逐项说明控制方法，并约定人工复核标准。",
    contentJson: JSON.stringify({ source: "local-sales-acceptance-fixture", scenario: "quality-color" })
  },
  {
    id: "sales-mat-delivery-stability",
    title: "稳定交付保障说明.pdf",
    category: "交付保障",
    description: "说明备料、排产、发货和异常沟通节点，帮助客户核对交付稳定性。",
    script: "用明确节点回应交付顾虑，不做未经核实的口头保证。",
    contentJson: JSON.stringify({ source: "local-sales-acceptance-fixture", scenario: "delivery-stability" })
  },
  {
    id: "sales-mat-sample-check",
    title: "样品与首批订单复核表.xlsx",
    category: "成交工具",
    description: "记录样品标准、颜色确认、批次要求和首批交付复核结果。",
    script: "客户有历史失败经历时，用小范围人工复核建立可追溯的信任依据。",
    contentJson: JSON.stringify({ source: "local-sales-acceptance-fixture", scenario: "sample-trust" })
  }
];

const replies = [
  { id: "sales-reply-price", title: "价格与自备料", content: "先比较整单成本和责任边界，再讨论哪种用料方式更合适。" },
  { id: "sales-reply-delivery", title: "急单与交期", content: "先核规格、数量、库存、生产和物流，再给出人工确认的排期。" },
  { id: "sales-reply-quality", title: "品质与稳定交付", content: "用批次一致性、色差控制和交付节点逐项回应，不做泛泛保证。" },
  { id: "sales-reply-material", title: "资料与样品", content: "资料和样品只用于辅助客户判断，使用前由销售人工确认。" },
  { id: "sales-reply-general", title: "通用销售承接", content: "先复述客户顾虑，补齐关键条件，再给出一个可执行的下一步。" }
];

module.exports = { businessPackId, enterpriseId, name, customers, documents, replies };
