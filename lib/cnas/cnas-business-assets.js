const businessPackId = "bp-cnas-sample";
const enterpriseId = "enterprise-local";
const name = "CNAS认可咨询";

const documents = [
  { id: "mat-001", title: "CNAS认可申请条件自查表.pdf", category: "申请条件", description: "帮助实验室核对人员、设备、方法、环境、体系运行和资料基础。", script: "先用这份自查表看清基础条件，再判断是否适合启动。", contentJson: JSON.stringify({ source: "historical-cnas-material-document" }) },
  { id: "mat-002", title: "CNAS认可流程与周期说明.pdf", category: "流程介绍", description: "说明准备、申请、文件评审、现场评审和整改验证，以及周期影响变量。", script: "周期需结合范围、资料完整度、整改效率和评审排期判断。", contentJson: JSON.stringify({ source: "historical-cnas-material-document" }) },
  { id: "mat-003", title: "实验室申请CNAS前期资料清单.docx", category: "准备清单", description: "覆盖组织人员、设备环境、方法技术和体系运行资料。", script: "先盘点已有资料，再按缺口排优先级。", contentJson: JSON.stringify({ source: "historical-cnas-material-document" }) },
  { id: "mat-004", title: "CNAS与CMA区别说明.pdf", category: "常见问题", description: "解释 CNAS 与 CMA 的定位、使用场景和评审关注点差异。", script: "已有 CMA 是基础，但不能直接等同于 CNAS 准备充分。", contentJson: JSON.stringify({ source: "historical-cnas-material-document" }) },
  { id: "mat-005", title: "实验室基础条件评估表.xlsx", category: "基础条件", description: "结构化收集人员、设备、场地、方法和体系运行现状。", script: "评估后把短板分为启动前、准备期和评审前事项。", contentJson: JSON.stringify({ source: "historical-cnas-material-document" }) },
  { id: "mat-006", title: "CNAS认可常见风险点说明.pdf", category: "风险说明", description: "梳理人员能力、设备环境、方法验证、体系运行和整改风险。", script: "风险应拆成可检查、可补齐的事项，不承诺结果。", contentJson: JSON.stringify({ source: "historical-cnas-material-document" }) },
  { id: "mat-007", title: "CNAS咨询服务推进计划.pptx", category: "服务方案", description: "说明正式评估、资料梳理、能力证明、评审准备和整改跟进。", script: "推进计划说明协作方式，不是结果保证。", contentJson: JSON.stringify({ source: "historical-cnas-material-document" }) },
  { id: "mat-008", title: "CNAS首次沟通问题清单.docx", category: "首次沟通", description: "收集申请目标、范围、人员设备、方法、资料现状、目标时间和决策人。", script: "首次沟通先补齐判断信息，再决定是否进入评估。", contentJson: JSON.stringify({ source: "historical-cnas-material-document" }) }
];

const replies = [
  { id: "reply-001", title: "申请条件", content: "是否适合启动 CNAS，建议先核对人员授权、设备校准、方法确认、环境条件、质量控制和体系运行记录，再做轻量评估。" },
  { id: "reply-002", title: "办理流程", content: "CNAS 通常包括基础诊断、范围确认、体系运行、资料整理、申请、文件评审、现场评审和整改验证。" },
  { id: "reply-003", title: "周期时间", content: "周期需结合申请范围、项目数量、资料完整度、整改效率和评审排期判断，不宜承诺固定月份。" },
  { id: "reply-004", title: "费用预算", content: "费用受申请范围、项目数量、体系成熟度、支持深度和整改工作量影响，应先评估再判断。" },
  { id: "reply-005", title: "CNAS 与 CMA 区别", content: "CMA 更偏资质认定，CNAS 更强调能力认可；已有 CMA 是基础，但仍需核对能力和体系运行证据。" },
  { id: "reply-006", title: "成功率 / 风险", content: "不能承诺结果，可以先识别人员、设备、方法、记录和整改风险，把准备工作拆成可检查事项。" },
  { id: "reply-007", title: "资料准备", content: "资料重点在于证明实验室真实连续运行；CMA 资料可作为基础，但需按 CNAS 关注点判断复用范围。" },
  { id: "reply-008", title: "实验室基础条件", content: "应同时看人员能力、设备校准、环境、方法验证、质量控制、原始记录和体系运行，硬件齐全只是基础。" },
  { id: "reply-009", title: "是否适合现在启动", content: "是否启动需结合基础条件、内部资源、申请范围和目标时间，信息不清时应先做申请条件评估。" }
];

const customers = [
  {
    id: "lead-001",
    name: "苏州衡准医疗器械检测中心",
    contact: "张总 / 质量负责人",
    stage: "deep_following",
    coreNeed: "已有 CMA，评估部分检测项目推进 CNAS 的启动条件",
    obstacle: "人员授权、设备校准、方法验证、体系运行记录和资料完整度待核对",
    stakeholderRead: "质量负责人推进，需实验室主任和决策人参与正式评估",
    lastCommunication: "客户询问 CNAS 与 CMA 区别、周期、费用、风险和当前启动时机。",
    risk: "不得在基础未确认前承诺周期、费用或结果",
    opportunity: "客户意向明确且愿意补充资料",
    nextAction: "发送自查表、基础条件评估表和前期资料清单，预约正式评估"
  }
];

const testCustomers = [
  {
    id: "lead-002",
    name: "测试客户B｜杭州恒准实验室",
    contact: "李经理 / 采购与品质负责人",
    stage: "deep_following",
    coreNeed: "验证材料品质稳定性，避免批次色差并提高交付稳定性",
    obstacle: "曾遇到其他供应商材料色差和交付不稳定，尚未建立信任",
    stakeholderRead: "采购负责人牵头，品质团队关注批次一致性，业务负责人关注稳定交付",
    lastCommunication: "客户主要担心品质稳定性，之前使用其他供应商材料时出现过色差和交付不稳定。",
    risk: "有其他供应商失败经历，若缺少品质与交付证明将难以继续推进",
    opportunity: "客户愿意在看到批次稳定性和交付保障证据后继续评估",
    nextAction: "提供品质稳定性、批次一致性和交付保障证明资料，约定人工复核节点"
  }
];

module.exports = { businessPackId, enterpriseId, name, documents, replies, customers, testCustomers };
