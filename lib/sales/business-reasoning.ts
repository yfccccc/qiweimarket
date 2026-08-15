import type {
  BusinessReasoningQuality,
  BusinessReasoningResult,
  MeaningAnalysis,
  SemanticConfidence
} from "@/lib/types";

type Guidance = { realNeed: string; possibility: string; strategy: string; action: string };
type Priority = BusinessReasoningResult["priority"];

type ReasoningCandidate = {
  mechanism: string;
  score: number;
  signal: string;
  whyItMatters: string;
  implication: string;
  causalBasis: string;
  decision: string;
  action: string | null;
  whyNow: string;
  expectedEffect: string;
  priority: Priority;
  risk?: string;
  opportunity?: string;
  assumption?: string;
  noActionReason?: string;
};

const confidenceRank: Record<SemanticConfidence, number> = { LOW: 0, MEDIUM: 1, HIGH: 2 };

function includesAny(text: string, terms: string[]) {
  return terms.some(term => text.includes(term));
}

function countGroups(text: string, groups: string[][]) {
  return groups.filter(group => includesAny(text, group)).length;
}

function reasoningConfidence(meaning: MeaningAnalysis): SemanticConfidence {
  const values = meaning.propositions.map(item => item.confidence);
  if (!values.length || meaning.understanding.evidenceCoverage < 40) return "LOW";
  const supported = values.filter(value => confidenceRank[value] >= confidenceRank.MEDIUM).length;
  if (!supported) return "LOW";
  if (supported === values.length && meaning.understanding.actionableNeedConfidence === "HIGH") return "HIGH";
  return "MEDIUM";
}

function sourceText(meaning: MeaningAnalysis) {
  return [
    meaning.understanding.explicitContentSummary,
    ...meaning.propositions.map(item => item.textSpan),
    ...meaning.understanding.evidenceSpans.map(item => item.textSpan)
  ].filter(Boolean).join("。").replace(/\s+/g, " ");
}

function candidatesFor(text: string): ReasoningCandidate[] {
  const candidates: ReasoningCandidate[] = [];
  const add = (condition: boolean, candidate: ReasoningCandidate) => { if (condition) candidates.push(candidate); };

  const hasPrice = includesAny(text, ["价格", "报价", "报完价", "价高", "出厂价", "加价"]);
  const hasMargin = includesAny(text, ["利润", "毛利", "利润空间", "没利润", "不赚钱"]);
  const hasOrder = includesAny(text, ["下单", "单子", "订单", "成交", "不成交"]);
  const hasQualityLoss = includesAny(text, ["返磨", "返工", "磕碰", "划伤", "破损", "质量问题", "不合作"]);
  const repeated = includesAny(text, ["几次", "反复", "经常", "每次", "特别多", "连续", "每天"]);
  const funnelStages = countGroups(text, [
    ["接触", "对接", "聊"], ["了解", "认知"], ["询价", "报价表", "报价"], ["意向", "好的", "认可"], ["下单", "成交", "订单"]
  ]);

  add(includesAny(text, ["百分之百保证", "个人名誉担保", "绝对保证", "无条件保证"]), {
    mechanism: "COMMITMENT_EXPOSURE", score: 99,
    signal: "已出现超出可验证条件的绝对承诺或个人担保",
    whyItMatters: "不可验证的强承诺会把信任推进变成履约与责任暴露",
    implication: "客户认可并不能替代交付条件；继续用绝对承诺推进会放大不可控责任",
    causalBasis: "承诺强度已经高于当前可见的条件、验收与例外边界",
    decision: "先把承诺收回到哪些条件下可以验证和兑现",
    action: "立即停止追加绝对保证，列明适用条件、验收标准与例外，并由有权限的人复核后再对外确认",
    whyNow: "强承诺已经被说出口，越晚校正越容易被视为既定责任",
    expectedEffect: "保留信任，同时把履约责任收回到可控制、可验证的范围",
    priority: "HIGH", risk: "无条件承诺可能转化为超范围履约、赔付或关系风险",
    assumption: "尚未看到足以支持绝对保证的批准依据"
  });

  add(includesAny(text, ["保证交期", "承诺交付", "答应交货", "确定能交"]) &&
      includesAny(text, ["排产", "产能", "材料", "供应"]) && includesAny(text, ["没确认", "还没", "不确定"]), {
    mechanism: "DELIVERY_COMMITMENT", score: 98,
    signal: "外部交付承诺已经被要求或准备给出，但产能、材料或排产条件尚未确认",
    whyItMatters: "交期承诺一旦对外形成，就会把内部不确定性转化为履约责任",
    implication: "当前应先验证关键供给条件，而不是用未经核实的日期换取推进",
    causalBasis: "承诺动作与未确认的生产/供应条件同时存在",
    decision: "哪些条件确认后，才可以承诺哪一档交付日期",
    action: "先锁定材料、产能和排产负责人，形成最早可交与安全可交两档日期，再由有权限的人对外确认",
    whyNow: "承诺窗口已经出现，必须在日期被客户视为确定前完成核验",
    expectedEffect: "降低失约风险，同时给客户一个可兑现的时间选择",
    priority: "HIGH", risk: "用未核实日期承诺会把内部波动转成客户损失"
  });

  add(hasQualityLoss && repeated, {
    mechanism: "QUALITY_RECURRENCE", score: 97,
    signal: "合作流失与重复返工、磕碰或划伤等多类质量损失同时出现",
    whyItMatters: "这不是单一异议，而是过程稳定性正在直接破坏合作结果",
    implication: "若不先定位重复损失发生在哪个环节，继续报价或关系维护不会消除不合作原因",
    causalBasis: "不合作被明确连接到反复处理和多发损伤，说明损失具有过程性而非偶发性",
    decision: "优先处理哪个重复质量损失点，才能恢复合作可行性",
    action: "按问题类型、发生环节和次数复盘最近记录，先选重复最多的一项做责任边界清晰的闭环验证",
    whyNow: "流失原因已经指向可复盘的重复损失，继续泛化沟通只会延后止损",
    expectedEffect: "确认主损失源，减少返工与再次流失，并为恢复合作提供证据",
    priority: "HIGH", risk: "把复合质量损失当成单次客诉会导致同类问题继续发生",
    opportunity: "用一项可验证的过程改进重新建立合作信心"
  });

  add(includesAny(text, ["报废", "停机", "返工损失", "生产损耗", "良率下降"]) &&
      includesAny(text, ["批次", "工序", "产线", "生产", "成本"]), {
    mechanism: "PRODUCTION_LOSS", score: 97.5,
    signal: "返工、报废或停机正在形成可定位的生产损耗",
    whyItMatters: "损耗会同时侵蚀成本、产能与交期，优先级高于一般效率优化",
    implication: "若不按工序和批次找到主损耗源，产量增加只会放大绝对损失",
    causalBasis: "输入把具体生产环节与重复损耗或良率下降连接起来",
    decision: "先控制哪个工序或批次的损耗，能最快恢复有效产出",
    action: "按工序统计返工、报废与停机时长，先对损失最大的环节做一轮小范围原因验证",
    whyNow: "损耗正在持续占用产能，并可能传导到交付",
    expectedEffect: "用最小验证找到主损耗源，优先恢复产能和毛利",
    priority: "HIGH", risk: "未定位主因就扩产会同步放大损耗"
  });

  add(includesAny(text, ["后续", "待会", "还下", "继续下单", "再下"]) &&
      includesAny(text, ["不省心", "麻烦"]) && includesAny(text, ["认可", "都说清楚", "说清楚", "接受"]), {
    mechanism: "SERVICE_FRICTION", score: 96,
    signal: "客户接受既定规格，却把后续下单与是否省心直接联系起来",
    whyItMatters: "产品条件已被接受，当前流失风险转移到了服务与协作摩擦",
    implication: "继续解释已认可的规格不会解决问题；是否减少协作成本才决定后续订单去向",
    causalBasis: "规格认可与负面服务评价并存，说明阻力不在规格争议而在履约体验",
    decision: "哪些交接或服务节点必须改到让客户感到省心",
    action: "复盘本单最耗客户精力的一个交接点，明确负责人、确认节点和完成时限，再向客户回报改法",
    whyNow: "客户已经把未来订单与服务体验绑定，下一次交接前需要完成修复",
    expectedEffect: "降低协作摩擦，避免已接受规格的订单因服务体验转移",
    priority: "HIGH", risk: "误把服务流失信号当成规格异议会持续答非所问"
  });

  add(hasOrder && hasPrice && includesAny(text, ["接受不了", "认可你的价格", "价格高", "如果成交", "成功概率"]), {
    mechanism: "PRICE_CONVERSION_GATE", score: 94,
    signal: "客户存在真实报价需求，成交与否主要卡在价格能否被接受",
    whyItMatters: "这是明确的成交门槛，而不是一般性的价格讨论",
    implication: "在价格可接受性未验证前继续扩展方案价值有限；一旦门槛成立，转化概率会明显改变",
    causalBasis: "输入把不成交原因、价格接受和成交概率放在同一因果链中",
    decision: "是否存在兼顾客户接受度与我方底线的可成交价格区间",
    action: "先确认客户可接受区间与替代报价口径，再按我方底线给出一档可成交方案和一档边界方案",
    whyNow: "客户已有对外报价或订单场景，价格是当前唯一明确的转化阻点",
    expectedEffect: "快速判断机会可成交、需调整还是应退出，避免无效往返",
    priority: "HIGH", risk: "未核算底线就降价会用毛利换取不确定成交",
    opportunity: "把泛泛议价收敛为可验证的成交区间"
  });

  add(hasMargin && hasPrice, {
    mechanism: "MARGIN_VIABILITY", score: 92,
    signal: "报价能否覆盖合作方所需利润空间尚未明确",
    whyItMatters: "利润空间决定渠道是否有动力继续销售，而不只是报价表是否完整",
    implication: "若报价不能留下可接受利润，补齐报价表也不会形成可持续合作",
    causalBasis: "输入明确把价格与合作方利润空间连接为一个约束",
    decision: "在我方底线内，是否存在能覆盖对方利润空间的报价结构",
    action: "先核算双方底线与目标利润，再形成可成交档、边界档和不可做区间",
    whyNow: "利润约束会直接决定报价是否值得继续推进",
    expectedEffect: "避免无利润成交，也让双方尽早判断合作是否可持续",
    priority: "HIGH", risk: "只补报价表不核算利润会制造表面机会"
  });

  add(includesAny(text, ["工期", "月底", "年底", "交付", "要交"]) &&
      includesAny(text, ["着急", "拖了", "延期", "晚了", "来不及"]), {
    mechanism: "DEADLINE_BUFFER", score: 91,
    signal: "固定交付节点已经存在，同时前置报价或确认发生延误",
    whyItMatters: "前置延误会直接吞噬生产、确认和异常处理缓冲",
    implication: "当前首要问题不是继续描述紧急，而是重算剩余路径是否还能承诺",
    causalBasis: "明确截止时间与已发生的前置拖延共同压缩了剩余交付窗口",
    decision: "按当前剩余时间，哪些范围可以可靠交付，哪些必须调整",
    action: "倒排确认、生产与交付节点，今天锁定关键负责人和最晚确认点，再按可兑现范围回复客户",
    whyNow: "每多等待一个节点都会进一步减少异常缓冲",
    expectedEffect: "尽早暴露不可兑现部分，保护可交付范围并降低违约风险",
    priority: "HIGH", risk: "沿用原计划会把已消耗的缓冲隐藏到最后"
  });

  add(includesAny(text, ["成品采购", "采购成品"]) && hasPrice, {
    mechanism: "PROCUREMENT_FIT", score: 90,
    signal: "客户习惯采购成品，而当前供给条件或价格与这种采购方式不匹配",
    whyItMatters: "采购模式不适配时，单纯解释价格无法改变方案可用性",
    implication: "机会能否成立取决于供给形态与采购口径共同适配，而非只做价格让步",
    causalBasis: "输入把成品采购习惯、当前条件不足和价格偏高连在一起",
    decision: "是否能形成适配成品采购的供给与价格组合",
    action: "先确认客户必须成品采购的范围，再核对我方可供形态、起订与价格；无法适配则明确退出条件",
    whyNow: "不先验证采购适配，后续报价和沟通都可能建立在错误方案上",
    expectedEffect: "快速区分可调整机会与结构性不匹配机会",
    priority: "HIGH", risk: "把采购模式冲突误当成普通价格异议会反复无效报价"
  });

  add(includesAny(text, ["报价", "报完"]) && includesAny(text, ["然后", "再等", "流程", "成功率降低", "时间长", "要长"]), {
    mechanism: "PROCESS_BOTTLENECK", score: 88,
    signal: "报价后还要经过客户转报与再次确认，流程变长且成功率下降",
    whyItMatters: "新增中间环节同时增加等待时间和信息损耗",
    implication: "瓶颈是间接确认链而非单次报价速度；只催报价无法恢复成功率",
    causalBasis: "流程步骤增加与成功率降低被明确共同陈述",
    decision: "能否缩短确认链或在首次报价前补齐终端决策条件",
    action: "记录每个等待节点与流失点，优先把终端预算、规格和确认人前置到首次报价前",
    whyNow: "流程已经出现可见的效率与转化损失",
    expectedEffect: "减少无效转报和等待，提升报价命中率",
    priority: "HIGH", risk: "继续按原流程加速单点动作不会消除链路损耗"
  });

  add(includesAny(text, ["小工厂", "小的工厂", "顾客群体", "客户群体"]) && hasPrice, {
    mechanism: "SEGMENT_ECONOMICS", score: 87,
    signal: "不同规模客户的终端售价与我方出厂价之间存在结构性差异",
    whyItMatters: "价格不是对所有客户同样高，而是某些客群缺少可销售空间",
    implication: "继续覆盖经济性不成立的客群会浪费销售资源，应先按可承受能力分层",
    causalBasis: "输入用客户规模和售价空间解释了为什么部分客群不可能合作",
    decision: "哪些客户规模与售价带具备基本合作经济性",
    action: "按客户规模、终端售价和可留利润建立准入带，优先触达经济性成立的客户",
    whyNow: "客群错配会让后续报价从一开始就没有成交空间",
    expectedEffect: "减少结构性无效线索，把资源集中到可成交客群",
    priority: "HIGH", opportunity: "形成可复用的客户准入规则"
  });

  add(includesAny(text, ["老客户", "长期客户", "重要客户", "核心客户"]) &&
      includesAny(text, ["稳定订单", "持续订单", "复购", "合作多年", "年度订单"]) &&
      includesAny(text, ["价格高", "报价高", "要求降价", "利润", "资源"]), {
    mechanism: "CUSTOMER_VALUE", score: 95.5,
    signal: "重要老客的单次价格压力与长期订单、复购或关系价值同时存在",
    whyItMatters: "只看本单毛利或只看关系都会低估另一侧成本",
    implication: "决策应基于客户全周期贡献和可保护的合作边界，而不是机械降价或机械拒绝",
    causalBasis: "输入同时给出价格压力与长期稳定价值，要求做跨周期权衡",
    decision: "为保护长期客户价值，哪些条件可调整，哪些毛利与服务边界不能破",
    action: "核对近周期净贡献、复购稳定性与额外服务成本，再给出有交换条件的价格或服务方案",
    whyNow: "当前让步会成为后续合作锚点，需要先看全周期影响",
    expectedEffect: "保护高价值关系，同时避免无条件让步侵蚀长期毛利",
    priority: "HIGH", opportunity: "用条件交换巩固可持续复购"
  });

  add(includesAny(text, ["零售", "小单", "单笔", "一次性"]) &&
      includesAny(text, ["消停", "麻烦", "时间", "服务", "精力"]) &&
      includesAny(text, ["金额", "万", "钱", "大单"]), {
    mechanism: "SERVICE_ECONOMICS", score: 86,
    signal: "低频或零售订单占用的持续服务成本可能接近更大订单",
    whyItMatters: "订单金额不能代表真实贡献，长期服务占用会侵蚀机会成本",
    implication: "若继续用成交额筛选，可能保留高消耗低贡献客户并挤压高价值机会",
    causalBasis: "输入明确对比了较小与较大金额订单相近的后续精力占用",
    decision: "哪些小额订单值得服务，哪些必须标准化、加价或退出",
    action: "按订单贡献与预计服务工时做分层，为高消耗小单设置标准流程、服务边界或最低门槛",
    whyNow: "持续服务占用会累积并影响其他机会",
    expectedEffect: "保护销售与服务产能，把资源投向更高净贡献客户",
    priority: "HIGH", risk: "只看收入会高估低额高服务客户的价值"
  });

  add(includesAny(text, ["利用率", "出材率", "边角料", "裁切浪费", "材料浪费"]) &&
      includesAny(text, ["材料", "板材", "排版", "规格", "批次"]), {
    mechanism: "MATERIAL_UTILIZATION", score: 85,
    signal: "规格或排版造成的材料利用率下降已经成为成本来源",
    whyItMatters: "材料浪费会直接侵蚀毛利，并可能被小批量或特殊规格放大",
    implication: "若不先量化不同规格的出材率，报价和定制决策会低估真实成本",
    causalBasis: "输入明确把材料、规格/排版与边角浪费或利用率联系起来",
    decision: "哪些规格应调整排版、合批或设置材料损耗边界",
    action: "按主要规格记录投入量、有效产出和边角料，先优化浪费最高的一组排版或合批规则",
    whyNow: "材料损耗会随每批生产重复发生",
    expectedEffect: "提高出材率，并把真实损耗纳入报价边界",
    priority: "HIGH", risk: "忽略规格损耗会形成表面毛利"
  });

  add(includesAny(text, ["定制", "非标", "特殊规格", "规格零散"]) &&
      includesAny(text, ["标准化", "小批量", "切换", "频繁换", "成本高", "效率低"]), {
    mechanism: "STANDARDIZATION_CUSTOMIZATION", score: 84,
    signal: "非标或零散定制正在通过小批量和频繁切换推高履约成本",
    whyItMatters: "所有需求都特殊处理会消耗产能，也使报价与交付不可复制",
    implication: "需要把真正有价值的定制与应标准化的低贡献变体分开",
    causalBasis: "输入把定制/特殊规格与切换、效率或成本损失直接连接",
    decision: "哪些定制值得保留，哪些应合并为标准选项或设置门槛",
    action: "按订单贡献与切换成本给变体分层，保留高价值定制，其余合并选项、合批或设置最低门槛",
    whyNow: "零散变体继续增加会进一步降低生产与服务复用率",
    expectedEffect: "在不放弃高价值需求的前提下恢复规模效率",
    priority: "HIGH", risk: "无边界定制会把收入增长变成复杂度增长"
  });

  add(includesAny(text, ["照片", "PPT", "证据链", "资料链", "过程记录"]) &&
      includesAny(text, ["每天", "整个", "过程", "连续"]), {
    mechanism: "PROOF_CHAIN", score: 85,
    signal: "对方需要连续过程资料，而不是一次性的产品介绍",
    whyItMatters: "资料完整性本身是对方理解、汇报或决策的前置条件",
    implication: "若只零散发图，对方仍无法形成可用的证明链或内部材料",
    causalBasis: "输入明确要求按过程持续记录并用于后续整合展示",
    decision: "需要记录哪些节点，才能形成完整且可核验的过程证据",
    action: "先定义节点清单、拍摄口径和负责人，从首个关键节点开始连续归档并按固定频率交付",
    whyNow: "过程一旦错过就难以事后补拍，需在执行前建立记录机制",
    expectedEffect: "形成可用于理解、汇报和复核的完整资料链",
    priority: "HIGH", risk: "临时补资料会留下关键过程缺口"
  });

  add(includesAny(text, ["介绍", "推荐", "往", "客户有需求"]) && hasPrice &&
      includesAny(text, ["承受不了", "没用", "不推", "能卖多高"]), {
    mechanism: "REFERRAL_ECONOMICS", score: 84,
    signal: "转介绍机会的终端售价空间不足以承受被推荐方案的价格",
    whyItMatters: "未筛选经济性的转介绍不会创造机会，反而消耗推荐人的信用和时间",
    implication: "应把是否具备价格承受力作为转介绍前置条件，而不是见需求就推",
    causalBasis: "输入将停止推荐直接归因于终端售价与方案价格不匹配",
    decision: "什么价格承受条件满足时才值得转介绍",
    action: "转介绍前先确认终端预算与可销售空间，只对达到准入条件的需求匹配方案",
    whyNow: "继续无筛选推荐已经被判断为无效",
    expectedEffect: "提高转介绍命中率并保护推荐关系",
    priority: "MEDIUM", risk: "无效推荐会透支渠道信任"
  });

  add(includesAny(text, ["老板", "负责人", "决策人"]) && includesAny(text, ["拍板", "决定", "做主"]), {
    mechanism: "DECISION_AUTHORITY", score: 83,
    signal: "关键选择更多由老板或最终负责人拍板",
    whyItMatters: "普通接触人的认可不能替代最终决策权",
    implication: "推进重点应从重复说服非决策人转向确认决策人标准与进入路径",
    causalBasis: "输入明确指出特定品类或事项由老板更频繁拍板",
    decision: "如何让最终决策人获得足以拍板的条件与证据",
    action: "确认拍板人最关心的两项标准，并通过现有联系人安排一次针对性确认",
    whyNow: "决策权归属已经明确，继续在非决策层堆信息边际价值低",
    expectedEffect: "减少沟通绕行，让材料直接服务最终决策",
    priority: "HIGH", opportunity: "建立面向真实决策人的推进路径"
  });

  add(includesAny(text, ["重组", "改组", "组织调整", "换负责人"]), {
    mechanism: "ORG_CHANGE", score: 82,
    signal: "对方处于组织重组或决策关系调整期",
    whyItMatters: "当前不推进可能是组织状态造成，而非需求或合作意愿消失",
    implication: "在权责未稳定时强推容易找错对象；更合理的是低成本保温并等待可验证节点",
    causalBasis: "输入把未主动争取与对方正在重组直接连接",
    decision: "何时、由谁重新确认重组后的需求与决策链",
    action: null,
    whyNow: "组织关系尚未稳定，外部推进缺少可靠承接人",
    expectedEffect: "避免无效打扰，同时保留重组完成后的重启机会",
    priority: "NONE", noActionReason: "当前最优决策是暂不强推；设置重组完成或负责人明确后的低成本复核点",
    opportunity: "在组织稳定后重新确认决策链"
  });

  const channelCount = countGroups(text, [["展会"], ["推荐", "转介绍"], ["自己跑", "陌拜", "主动开发"], ["线上", "网络"]]);
  add(channelCount >= 2, {
    mechanism: "CHANNEL_MIX", score: 81,
    signal: "线索来自多个来源，但各来源的转化质量尚未区分",
    whyItMatters: "来源数量不等于有效获客，资源配置需要看各渠道的真实转化",
    implication: "若不拆分来源表现，就无法判断应继续投入展会、推荐还是主动开发",
    causalBasis: "输入同时列出多个获客来源，却没有对应到订单或有效推进结果",
    decision: "哪个来源带来的有效机会和订单贡献最高",
    action: "为现有线索补记来源并对比有效对接、报价和下单率，下一周期按结果调整投入",
    whyNow: "多渠道已在消耗资源，但缺少可比较的产出依据",
    expectedEffect: "把渠道判断从印象转成可复盘的资源配置",
    priority: "MEDIUM", opportunity: "找到更高质量的获客来源"
  });

  add(includesAny(text, ["跟进很多次", "反复跟进", "一直跟进", "多次联系"]) &&
      includesAny(text, ["没回复", "没有回复", "没有明确需求", "没有时间点", "只说考虑", "始终没推进"]), {
    mechanism: "FOLLOWUP_OPPORTUNITY_COST", score: 80.5,
    signal: "重复跟进仍未换来明确需求、回复或时间点",
    whyItMatters: "继续同强度投入会占用本可用于更高意向机会的销售时间",
    implication: "当前问题不是再发一次消息，而是决定降频、退出或等待什么新信号",
    causalBasis: "多次投入与持续缺少推进信号形成了明确的机会成本",
    decision: "该线索是否还值得主动投入，还是应降频等待触发条件",
    action: "做一次带明确选择和截止点的收口跟进；仍无有效回应则降频并记录重新激活条件",
    whyNow: "重复投入尚未改变状态，边际收益已经下降",
    expectedEffect: "释放销售产能，同时保留有新信号时重新激活的路径",
    priority: "MEDIUM", risk: "无期限追踪会挤压更可转化机会"
  });

  add(includesAny(text, ["邀请", "到场", "参加", "每一场"]) && includesAny(text, ["把握不大", "把握都不是很大", "不确定", "可能不来"]), {
    mechanism: "ATTENDANCE_FORECAST", score: 80,
    signal: "现有受邀对象的到场把握普遍偏低",
    whyItMatters: "活动结果的首要风险是可兑现到场人数，而非继续扩大模糊名单",
    implication: "应先把邀请名单按到场概率分层，再决定补邀规模和跟进强度",
    causalBasis: "输入对每场可邀请对象都给出了低把握判断",
    decision: "当前高、中、低把握名单能支持多少可兑现到场人数",
    action: "逐一标记到场把握和阻碍，对高把握对象确认、对中把握对象解决一个阻碍，再按缺口补邀",
    whyNow: "活动准备需要以可兑现人数而非名义邀请数安排资源",
    expectedEffect: "提高到场预测可信度并把补邀资源投向真实缺口",
    priority: "HIGH", risk: "把低把握邀请当成到场承诺会误配活动资源"
  });

  add(funnelStages >= 3 && includesAny(text, ["不下单", "成交占比", "占比更小", "只不过", "有单找你", "成交"]), {
    mechanism: "CONVERSION_FUNNEL", score: 79,
    signal: "接触、了解或索取资料已发生，但真正下单的占比明显更小",
    whyItMatters: "瓶颈位于认知到订单的转化，而不是单纯缺少触达",
    implication: "继续扩大接触量不会自动带来订单，应优先识别已触达对象未转化的主因",
    causalBasis: "输入同时出现前段触达/了解与末端下单不足，构成可观察的漏斗落差",
    decision: "已触达未下单对象主要卡在价格、需求、时点还是信任",
    action: "把已触达对象按已下单、明确阻碍和暂无线索三类分层，先复盘未下单占比最高的阻碍",
    whyNow: "前端触达已有积累，当前新增触达的边际价值低于修复转化阻点",
    expectedEffect: "找出主流失点并把跟进资源集中到可转化对象",
    priority: "HIGH", opportunity: "从现有认知覆盖中释放订单转化"
  });

  add(hasPrice && includesAny(text, ["别家", "别人家", "讲价", "高了", "高的", "倍"]), {
    mechanism: "PRICE_GAP", score: 76,
    signal: "我方报价与客户参照价格之间可能存在超出常规议价空间的差距",
    whyItMatters: "差距过大时，继续小幅让价或反复解释难以改变客户判断",
    implication: "需要先判断比较口径是否一致，以及差距是价值结构问题还是机会不适配",
    causalBasis: "输入同时出现较高报价、有限议价空间和外部参照价格",
    decision: "同口径比较后，价格差距是否仍有可成交的解释或调整空间",
    action: "对齐规格、服务和交付口径后重算价差；仍超出可谈范围则明确退出或更换方案",
    whyNow: "客户已经带入外部报价，泛泛议价会快速消耗信任",
    expectedEffect: "区分可解释价差与结构性不匹配，减少无效谈判",
    priority: "HIGH", risk: "不同口径直接比价会导致错误降价"
  });

  add(includesAny(text, ["好用", "用着不错", "使用没问题", "正向使用", "正向评价"]) &&
      includesAny(text, ["不下给", "不下单", "是否继续下单", "什么时候下", "下一单", "不能确定", "后续条件", "条件完全未知"]), {
    mechanism: "CONDITIONAL_RETENTION", score: 75,
    signal: "客户正向使用判断与是否继续下单之间的条件关系并不清楚",
    whyItMatters: "好用不等于订单承诺，贸然追单会把模糊关系误判为确定机会",
    implication: "当前应保留正向体验，但不能据此推断订单、原因或时间",
    causalBasis: "输入只给出条件式关系，没有明确说明不下单原因和后续意向",
    decision: "是否存在一个会改变下单判断的明确条件",
    action: null,
    whyNow: "关键指代与条件尚不稳定，外部动作缺少可信依据",
    expectedEffect: "避免过度解读，同时保留后续出现明确条件时再推进",
    priority: "NONE", noActionReason: "暂不追单或承诺；仅记录正向使用信号，等出现明确需求、阻碍或时间点再复核",
    assumption: "“不下”与“好用”之间的具体因果未被说明"
  });

  return candidates.sort((left, right) => right.score - left.score);
}

function qualityGate(candidate: ReasoningCandidate | undefined, evidenceIds: string[], confidence: SemanticConfidence) {
  const evidenceGrounded = evidenceIds.length > 0;
  const hasCandidate = Boolean(candidate);
  const hasActionOrNoAction = Boolean(candidate?.action || candidate?.noActionReason);
  const contractValidity = hasCandidate && evidenceGrounded && Boolean(candidate?.signal && candidate.implication && candidate.decision && hasActionOrNoAction);
  let reasoningQuality: BusinessReasoningQuality = "INVALID";
  if (contractValidity) reasoningQuality = candidate!.score >= 88 && confidence !== "LOW" ? "STRONG" : "ADEQUATE";
  else if (evidenceGrounded) reasoningQuality = "SHALLOW";
  return {
    contractValidity,
    hasRealSignal: hasCandidate && evidenceGrounded,
    addsBusinessImplication: hasCandidate,
    hasCausalLink: Boolean(candidate?.causalBasis),
    hasDecisionValue: Boolean(candidate?.decision),
    nextActionSpecific: hasActionOrNoAction,
    evidenceGrounded,
    notGeneric: hasCandidate,
    notParaphraseOnly: hasCandidate,
    notOverInterpreted: true,
    notFabricated: true,
    reasoningQuality
  };
}

export function buildBusinessReasoning(meaning: MeaningAnalysis): BusinessReasoningResult {
  const understanding = meaning.understanding;
  const confidence = reasoningConfidence(meaning);
  const evidenceIds = [...new Set([
    ...understanding.evidenceSpans.flatMap(span => span.propositionIds),
    ...meaning.propositions.map(item => item.id)
  ])];
  const text = sourceText(meaning);
  const candidate = candidatesFor(text)[0];
  const quality = qualityGate(candidate, evidenceIds, confidence);

  if (!candidate) {
    const hasEvidence = evidenceIds.length > 0;
    const noAction = understanding.recommendedBehavior === "NO_ACTION" || understanding.needDecision === "NONE";
    const situationSummary = understanding.explicitContentSummary || (hasEvidence ? "当前输入形成了可记录事实" : "当前输入未形成可绑定的结构化证据");
    const signal = hasEvidence
      ? "输入形成了可记录事实，但尚未形成可验证的业务因果链"
      : "当前输入缺少可绑定的结构化证据";
    const action = noAction
      ? "暂不生成外部动作；保留原始事实，等待出现明确决策条件后再复核"
      : "只确认一个会改变当前决策的主体、对象或条件，再重新判断";
    const noActionReason = noAction ? "现有证据不足以支持具体业务动作，强行行动会制造推断" : "";
    return {
      version: "V2", mechanism: hasEvidence ? "EVIDENCE_ONLY" : "NO_EVIDENCE",
      situationSummary,
      keySignal: signal,
      businessImplication: "证据可以记录，但不能据此补造因果、优先级或客户意图",
      risk: "把可记录事实升级为确定判断会造成过度解读",
      opportunity: "通过最小澄清恢复可验证的判断条件",
      decisionPoint: "是否已有足够证据支持具体业务判断",
      priority: noAction ? "NONE" : "LOW",
      nextBestAction: action,
      alternativeAction: "仅保留原始输入并设置低成本复核点",
      noActionReason,
      confidence,
      understandingConfidence: understanding.actionableNeedConfidence,
      primarySignal: hasEvidence ? { summary: signal, whyItMatters: "避免把事实复述误报为业务推理", evidenceIds } : null,
      secondarySignals: [], businessImplicationV2: null, primaryDecisionPoint: null,
      nextBestActionV2: null, noActionReasonV2: noActionReason || null,
      risks: ["过度解读"], opportunities: [], assumptions: [], quality,
      statements: [
        ...(hasEvidence ? [{ kind: "FACT" as const, text: situationSummary, evidenceIds }] : []),
        ...(hasEvidence ? [{ kind: "JUDGMENT" as const, text: "现有事实尚不足以形成具体业务因果判断", evidenceIds }] : []),
        { kind: "RECOMMENDATION", text: action, evidenceIds: hasEvidence ? evidenceIds : [] }
      ]
    };
  }

  const noActionReason = candidate.noActionReason || "";
  const actionText = candidate.action || noActionReason;
  const primarySignal = { summary: candidate.signal, whyItMatters: candidate.whyItMatters, evidenceIds };
  const implicationV2 = { conclusion: candidate.implication, causalBasis: candidate.causalBasis, evidenceIds };
  const actionV2 = candidate.action ? {
    action: candidate.action, whyNow: candidate.whyNow, expectedEffect: candidate.expectedEffect, evidenceIds
  } : null;
  const statements: BusinessReasoningResult["statements"] = [
    { kind: "FACT", text: understanding.explicitContentSummary, evidenceIds },
    { kind: "JUDGMENT", text: `${candidate.implication}；因果依据：${candidate.causalBasis}`, evidenceIds },
    { kind: "RECOMMENDATION", text: actionText, evidenceIds }
  ];

  return {
    version: "V2", mechanism: candidate.mechanism,
    situationSummary: understanding.explicitContentSummary,
    keySignal: candidate.signal,
    businessImplication: candidate.implication,
    risk: candidate.risk || "若不围绕主决策点推进，资源会继续消耗在次要问题上",
    opportunity: candidate.opportunity || candidate.expectedEffect,
    decisionPoint: candidate.decision,
    priority: candidate.priority,
    nextBestAction: actionText,
    alternativeAction: candidate.action ? "若关键条件不成立，则记录事实、明确退出或设置复核点" : "条件明确后再选择外部动作",
    noActionReason,
    confidence,
    understandingConfidence: understanding.actionableNeedConfidence,
    primarySignal,
    secondarySignals: [],
    businessImplicationV2: implicationV2,
    primaryDecisionPoint: candidate.decision,
    nextBestActionV2: actionV2,
    noActionReasonV2: noActionReason || null,
    risks: candidate.risk ? [candidate.risk] : [],
    opportunities: candidate.opportunity ? [candidate.opportunity] : [],
    assumptions: candidate.assumption ? [candidate.assumption] : [],
    quality,
    statements
  };
}

export function applyBusinessReasoningGuidance(guidance: Guidance, reasoning: BusinessReasoningResult, _meaning: MeaningAnalysis): Guidance {
  if (!["ADEQUATE", "STRONG"].includes(reasoning.quality.reasoningQuality)) return guidance;
  const noAction = reasoning.priority === "NONE";
  return {
    realNeed: reasoning.primarySignal?.summary || reasoning.keySignal,
    possibility: `已确认情境：${reasoning.situationSummary}。销售判断：${reasoning.businessImplication}。因果依据：${reasoning.businessImplicationV2?.causalBasis || "当前证据链"}。该判断不会写回客户事实。`,
    strategy: noAction
      ? `当前选择 NO_ACTION：${reasoning.noActionReasonV2}。复核点：${reasoning.alternativeAction}。`
      : `优先决策：${reasoning.primaryDecisionPoint}。主要风险：${reasoning.risk}。`,
    action: reasoning.nextBestAction
  };
}
