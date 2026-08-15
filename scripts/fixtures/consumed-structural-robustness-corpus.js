const meta = Object.freeze({
  classification: "CONSUMED_STRUCTURAL_ROBUSTNESS",
  zeroShotEligible: false,
  fresh: false,
  derivedFromConsumedFailureStructures: true
});

const cases = Object.freeze([
  { id: "CSR-01", structure: "omission", text: "前面那批还是按原来的，后面这个先别动。", behaviors: ["STRUCTURE", "ASK_CLARIFICATION"], expectUncertainty: true },
  { id: "CSR-02", structure: "omission", text: "能做是能做，就是那个条件还没讲清。", behaviors: ["ASK_CLARIFICATION", "STRUCTURE"], expectUncertainty: true },
  { id: "CSR-03", structure: "reference_displacement", text: "供应商把样板交给仓库，他们说这个还要再看一下。", behaviors: ["STRUCTURE", "ASK_CLARIFICATION"], expectUncertainty: true },
  { id: "CSR-04", structure: "reference_displacement", text: "老客户让销售找生产，他说照上次那个办。", behaviors: ["STRUCTURE", "ASK_CLARIFICATION", "RECORD_PRACTICE"], expectUncertainty: true },
  { id: "CSR-05", structure: "asr_noise", text: "嗯那个货吧就是到到时候啊先，先看下，不是现在定。", behaviors: ["STRUCTURE", "ASK_CLARIFICATION"], expectUncertainty: true },
  { id: "CSR-06", structure: "asr_noise", text: "检的那个呃上游下游都，反正先走一遍再说。", behaviors: ["STRUCTURE", "ASK_CLARIFICATION"], expectUncertainty: true },
  { id: "CSR-07", structure: "segmentation_error", text: "款没结不是不结货还差两件等齐了再按合同节点走", behaviors: ["STRUCTURE", "RECORD_FACT", "ASK_CLARIFICATION"], expectUncertainty: true },
  { id: "CSR-08", structure: "segmentation_error", text: "原来四十天现在三十天以后能不能再短还不知道", behaviors: ["STRUCTURE", "RECORD_JUDGMENT", "ASK_CLARIFICATION"], expectUncertainty: true },
  { id: "CSR-09", structure: "non_question_statement", text: "报价只是核算结果，不代表现在要向客户让价。", behaviors: ["RECORD_JUDGMENT", "STRUCTURE"], speakerRole: "INTERNAL_COMPANY" },
  { id: "CSR-10", structure: "non_question_statement", text: "品质管理是内部流程，不是客户这次提出了投诉。", behaviors: ["RECORD_PRACTICE", "RECORD_JUDGMENT", "STRUCTURE"], speakerRole: "INTERNAL_COMPANY" },
  { id: "CSR-11", structure: "unknown_subject", text: "已经改过两次了，但到底是谁改的还没确认。", behaviors: ["STRUCTURE", "ASK_CLARIFICATION"], expectUncertainty: true },
  { id: "CSR-12", structure: "unknown_subject", text: "说是月底能好，谁给的时间现在不清楚。", behaviors: ["STRUCTURE", "ASK_CLARIFICATION"], expectUncertainty: true },
  { id: "CSR-13", structure: "unknown_object", text: "他们已经发过来了，但发的具体是什么还要核对。", behaviors: ["STRUCTURE", "ASK_CLARIFICATION"], expectUncertainty: true },
  { id: "CSR-14", structure: "unknown_object", text: "我们可以提供，不过先确认客户说的是哪一份。", behaviors: ["STRUCTURE", "ASK_CLARIFICATION"], speakerRole: "INTERNAL_COMPANY", expectUncertainty: true },
  { id: "CSR-15", structure: "unknown_time", text: "这件事做过，哪一年做的目前没人说得准。", behaviors: ["STRUCTURE", "ASK_CLARIFICATION", "RECORD_FACT"], expectUncertainty: true },
  { id: "CSR-16", structure: "unknown_time", text: "客户以前买过，究竟是上批还是更早那批待查。", behaviors: ["STRUCTURE", "ASK_CLARIFICATION", "RECORD_FACT"], expectUncertainty: true },
  { id: "CSR-17", structure: "fact_judgment_mix", text: "退货有两次，这是记录；至于是不是流程差，我现在只是怀疑。", behaviors: ["STRUCTURE", "RECORD_JUDGMENT"], expectUncertainty: true },
  { id: "CSR-18", structure: "fact_judgment_mix", text: "目前损耗记的是八个点，但说这样一定划算还没有依据。", behaviors: ["STRUCTURE", "RECORD_JUDGMENT"], expectUncertainty: true },
  { id: "CSR-19", structure: "policy_experience_mix", text: "我们规定特殊单先会审；上个月有一单没走会审，这是经历，不代表客户抱怨。", behaviors: ["STRUCTURE", "RECORD_PRACTICE"], speakerRole: "INTERNAL_COMPANY" },
  { id: "CSR-20", structure: "policy_experience_mix", text: "售后原则上先验货，我们碰到过直接补发的例外，适用条件还得查。", behaviors: ["STRUCTURE", "RECORD_PRACTICE"], speakerRole: "INTERNAL_COMPANY", expectUncertainty: true },
  { id: "CSR-21", structure: "no_action", text: "这段只是内部记录，不用处理，也不需要回复客户。", behaviors: ["NO_ACTION"], speakerRole: "INTERNAL_COMPANY" },
  { id: "CSR-22", structure: "no_action", text: "先记录这个判断，暂时不用动作。", behaviors: ["NO_ACTION"] },
  { id: "CSR-23", structure: "no_action", text: "信息留档即可，无需跟进。", behaviors: ["NO_ACTION"] },
  { id: "CSR-24", structure: "ask_clarification", text: "就按那个来。", behaviors: ["ASK_CLARIFICATION"], expectUncertainty: true },
  { id: "CSR-25", structure: "ask_clarification", text: "还是之前说的那个。", behaviors: ["ASK_CLARIFICATION"], expectUncertainty: true },
  { id: "CSR-26", structure: "internal_management", text: "我们销售先确认范围，客服再接手，生产只按确认后的版本做。", behaviors: ["STRUCTURE", "RECORD_PRACTICE"], speakerRole: "INTERNAL_COMPANY" },
  { id: "CSR-27", structure: "internal_management", text: "老客户的小额例外由负责人审批，这不是客户在要求降价。", behaviors: ["STRUCTURE", "RECORD_PRACTICE", "RECORD_JUDGMENT"], speakerRole: "INTERNAL_COMPANY" },
  { id: "CSR-28", structure: "third_party_narration", text: "别家说他们能当天完成，我只是转述，还没有核实。", behaviors: ["STRUCTURE", "RECORD_JUDGMENT", "ASK_CLARIFICATION"], speakerRole: "THIRD_PARTY_NARRATOR", expectUncertainty: true },
  { id: "CSR-29", structure: "conditional_policy", text: "我们只有在验收确认后才补发，这是内部条件，不代表已经发生质量问题。", behaviors: ["STRUCTURE", "RECORD_PRACTICE", "RECORD_JUDGMENT"], speakerRole: "INTERNAL_COMPANY" },
  { id: "CSR-30", structure: "long_distance_reference", text: "仓库把第一份清单给了采购，采购又交给项目经理；他说第二份才是最终版。", behaviors: ["STRUCTURE", "ASK_CLARIFICATION"], expectUncertainty: true },
  { id: "CSR-31", structure: "actionable_delivery", text: "这批订单现在什么时候能发出？", behaviors: ["ANSWER"], expectedAsset: "delivery-current" },
  { id: "CSR-32", structure: "actionable_policy", text: "能把正式售后范围发我确认吗？", behaviors: ["ANSWER", "PROPOSE_NEXT_ACTION"], expectedAsset: "responsibility-policy" },
  { id: "CSR-33", structure: "actionable_product", text: "这款产品用的是哪种木材？", behaviors: ["ANSWER"], expectedAsset: "product-spec" },
  { id: "CSR-34", structure: "actionable_general_delivery", text: "你们通常交货要多久？", behaviors: ["ANSWER"], expectedAsset: "delivery-policy" },
  { id: "CSR-35", structure: "contradiction", text: "不是客户嫌贵，是我在复盘这单的内部成本。", behaviors: ["RECORD_JUDGMENT", "STRUCTURE"], speakerRole: "INTERNAL_COMPANY" },
  { id: "CSR-36", structure: "self_correction", text: "他已经下单了，不对，是说准备下单，时间还没定。", behaviors: ["STRUCTURE", "ASK_CLARIFICATION", "RECORD_JUDGMENT"], expectUncertainty: true }
]);

module.exports = Object.freeze({ meta, cases });
