import type {
  BusinessMeaningFamily,
  BusinessReasoningResult,
  MeaningAnalysis,
  RecommendedBehavior,
  SemanticBusinessSubject,
  SemanticConfidence
} from "@/lib/types";

type Guidance = { realNeed: string; possibility: string; strategy: string; action: string };

const subjectNames: Record<SemanticBusinessSubject, string> = {
  PRICE: "价格", DISCOUNT: "优惠", PAYMENT: "付款", QUOTE: "报价", DELIVERY: "交付",
  ORDER: "订单", PURCHASE: "采购", INVENTORY: "库存", QUALITY: "质量", COLOR: "颜色",
  APPEARANCE: "外观", CRACK: "开裂", MATERIAL: "材料", PROCESS: "工艺", PRODUCT: "产品",
  COMPANY_CAPABILITY: "供应能力", RESPONSIBILITY: "责任", WARRANTY: "保障", COMMITMENT: "承诺",
  SERVICE: "沟通与服务", DECISION: "决策", HISTORY: "历史情况", UNKNOWN: "待确认对象"
};

const familyReasoning: Record<BusinessMeaningFamily, { implication: string; decision: string }> = {
  COMMERCIAL_ECONOMICS: {
    implication: "价格、利润、规模或金额共同构成商业可行性约束，不能只按单一价格异议处理",
    decision: "同一口径下的经济性是否支持继续推进"
  },
  PROCUREMENT_PRACTICE: {
    implication: "采购方式会直接限制适用的供货、库存和报价方案",
    decision: "当前方案是否适配对方的采购方式"
  },
  PRODUCTION_PRACTICE: {
    implication: "生产方式会影响成本、交期、质量控制与合作边界",
    decision: "哪一种生产安排最符合当前约束"
  },
  PRODUCT_REQUIREMENT: {
    implication: "明确要求应先成为验收和方案边界，而不是被降级成普通咨询",
    decision: "要求的适用范围和验收标准是否已明确"
  },
  SUPPLIER_CAPABILITY: {
    implication: "供应能力判断需要正式依据，能力边界会决定机会是否值得继续",
    decision: "经批准的能力范围能否覆盖明确需求"
  },
  QUALITY_RISK: {
    implication: "质量风险会影响验收、返工成本与后续合作意愿",
    decision: "最先需要验证的风险条件和控制点是什么"
  },
  PROCESS_JUDGMENT: {
    implication: "工艺判断需要与实际对象、指标和经验依据分开记录",
    decision: "该判断是否足以改变当前方案或验证顺序"
  },
  MATERIAL_KNOWLEDGE: {
    implication: "材料认知只有落到用途、等级和验收维度后才能支持选择",
    decision: "需要比较的材料对象和业务维度是否明确"
  },
  CUSTOMER_DECISION: {
    implication: "当前信息包含决策条件或倾向，销售应围绕真正门槛推进",
    decision: "阻止或触发决策的核心条件是什么"
  },
  RELATIONSHIP_SIGNAL: {
    implication: "关系触达、认知和实际决策或转化需要分层判断",
    decision: "关系信号是否已转成可验证的推进条件"
  },
  OPERATING_CONTEXT: {
    implication: "经营事实需要组合成情境后再决定优先级，逐句复述不足以支持行动",
    decision: "这些事实共同影响的当前业务选择是什么"
  },
  DELIVERY_CONTEXT: {
    implication: "时间节点与前置动作共同决定剩余交付缓冲和推进风险",
    decision: "当前最影响目标时间的阻塞点是什么"
  }
};

const confidenceRank: Record<SemanticConfidence, number> = { LOW: 0, MEDIUM: 1, HIGH: 2 };

function reasoningConfidence(meaning: MeaningAnalysis): SemanticConfidence {
  const values = meaning.propositions.map(item => item.confidence);
  if (!values.length || meaning.understanding.evidenceCoverage < 40) return "LOW";
  const supported = values.filter(value => confidenceRank[value] >= confidenceRank.MEDIUM).length;
  if (!supported) return "LOW";
  if (supported === values.length && meaning.understanding.actionableNeedConfidence === "HIGH") return "HIGH";
  return "MEDIUM";
}

function dominantFamily(meaning: MeaningAnalysis): BusinessMeaningFamily {
  const counts = new Map<BusinessMeaningFamily, number>();
  meaning.meaningUnits.forEach(unit => counts.set(unit.family, (counts.get(unit.family) || 0) + 1));
  return [...counts.entries()].sort((left, right) => right[1] - left[1])[0]?.[0] || "OPERATING_CONTEXT";
}

function focusSubjects(meaning: MeaningAnalysis) {
  const subjects = [...new Set(meaning.propositions.map(item => item.subject).filter(item => item !== "UNKNOWN"))];
  return subjects.slice(0, 3).map(item => subjectNames[item]).join("、") || "当前业务情境";
}

function actionFor(meaning: MeaningAnalysis, decisionPoint: string, focus: string, behavior: RecommendedBehavior) {
  const understanding = meaning.understanding;
  if (behavior === "NO_ACTION") {
    return {
      action: "无需立即对外行动；保留已确认内容，只在它影响当前决策时再澄清关键指代",
      alternative: "设置低成本复查节点，不生成客户回复或资料推荐",
      noActionReason: "当前信息提供了经营观察，但没有足够明确的外部行动需求"
    };
  }
  if (behavior === "ASK_CLARIFICATION") {
    const missing = understanding.missingInformation.slice(0, 3).join("、") || "主体、对象和适用范围";
    return {
      action: `只确认会改变“${decisionPoint}”判断的${missing}`,
      alternative: `先按低置信度记录${focus}，不提前推动方案`,
      noActionReason: ""
    };
  }
  if (meaning.propositions.some(item => item.comparison) || meaning.meaningUnits.some(item => item.type === "COMPARISON")) {
    return {
      action: `按同一口径比较${focus}，验证“${decisionPoint}”后再决定下一步`,
      alternative: "若比较口径无法统一，先停止结论性建议并记录差异",
      noActionReason: ""
    };
  }
  if (meaning.propositions.some(item => item.condition) || meaning.propositions.some(item => item.modality === "CONDITIONAL")) {
    return {
      action: `确认触发条件、适用对象和结果边界，再判断“${decisionPoint}”`,
      alternative: "条件未满足前保持记录或低成本跟进",
      noActionReason: ""
    };
  }
  return {
    action: `围绕“${decisionPoint}”核对一个最关键证据，并据此确定${focus}的推进优先级`,
    alternative: "若当前证据不足以改变决策，只记录事实并设置复查节点",
    noActionReason: ""
  };
}

export function buildBusinessReasoning(meaning: MeaningAnalysis): BusinessReasoningResult {
  const understanding = meaning.understanding;
  const family = dominantFamily(meaning);
  const familyRule = familyReasoning[family];
  const focus = focusSubjects(meaning);
  const evidenceIds = understanding.evidenceSpans.flatMap(span => span.propositionIds);
  const statementEvidenceIds = evidenceIds.length ? [...new Set(evidenceIds)] : meaning.propositions.map(item => item.id);
  if (!statementEvidenceIds.length) {
    const noAction = understanding.recommendedBehavior === "NO_ACTION" || understanding.needDecision === "NONE";
    const nextBestAction = noAction
      ? "无需立即行动；保留原始输入，且不生成客户事实、业务判断或资料推荐"
      : "请补充一个可明确绑定的主体、对象或事件，再进行业务判断";
    return {
      situationSummary: understanding.explicitContentSummary || "当前输入未形成可绑定的结构化证据",
      keySignal: "当前输入缺少可绑定的结构化证据",
      businessImplication: "不形成业务判断，避免把低质量片段升级为确定情境",
      risk: "在无证据时继续推理会制造主体、对象或因果关系",
      opportunity: "通过最小澄清恢复可验证的证据链",
      decisionPoint: "是否已有足够证据支持业务判断",
      priority: noAction ? "NONE" : "LOW",
      nextBestAction,
      alternativeAction: "仅保存原始输入并等待新的明确证据",
      noActionReason: noAction ? "当前没有可验证事实，也没有明确外部行动需求" : "",
      confidence: "LOW",
      statements: [{ kind: "RECOMMENDATION", text: nextBestAction, evidenceIds: [] }]
    };
  }
  const confidence = reasoningConfidence(meaning);
  const multiEvent = understanding.events.length > 1 || meaning.propositions.length > 2;
  const hasTimeRelation = new Set(meaning.propositions.map(item => item.temporal).filter(item => item !== "UNKNOWN")).size > 1;
  const hasQuantity = meaning.propositions.some(item => item.quantities.length > 0);
  const relationSignal = [multiEvent ? "多项事件" : "单一事件", hasTimeRelation ? "跨时间关系" : "", hasQuantity ? "明确业务量化信息" : ""]
    .filter(Boolean).join("、");
  const keySignal = `${focus}中出现${relationSignal || "可用于判断的明确陈述"}`;
  const action = actionFor(meaning, familyRule.decision, focus, understanding.recommendedBehavior);
  const priority = action.noActionReason ? "NONE"
    : understanding.needDecision === "ACTIONABLE" || meaning.businessImplications.length > 0 ? "HIGH"
      : confidence === "LOW" ? "LOW" : "MEDIUM";
  const implication = multiEvent
    ? `${familyRule.implication}；多项事件应作为一个关系情境处理，而不是逐句回显`
    : familyRule.implication;
  const statements: BusinessReasoningResult["statements"] = [];
  if (understanding.explicitContentSummary && statementEvidenceIds.length) statements.push({
    kind: "FACT", text: understanding.explicitContentSummary, evidenceIds: statementEvidenceIds
  });
  if (implication) statements.push({ kind: "JUDGMENT", text: implication, evidenceIds: statementEvidenceIds });
  if (action.action) statements.push({ kind: "RECOMMENDATION", text: action.action, evidenceIds: statementEvidenceIds });

  return {
    situationSummary: understanding.explicitContentSummary,
    keySignal,
    businessImplication: implication,
    risk: confidence === "LOW"
      ? "关键主体、对象或关系仍不稳定，过早行动会放大错误归因"
      : "若只复述原话而不识别决策点，销售会在低价值澄清上消耗时间",
    opportunity: `用已确认的${focus}证据缩小一个决策点，而不创造新的客户事实`,
    decisionPoint: familyRule.decision,
    priority,
    nextBestAction: action.action,
    alternativeAction: action.alternative,
    noActionReason: action.noActionReason,
    confidence,
    statements
  };
}

export function applyBusinessReasoningGuidance(guidance: Guidance, reasoning: BusinessReasoningResult, meaning: MeaningAnalysis): Guidance {
  const genericStructuralGuidance = guidance.realNeed === "准确保留并结构化客户明确陈述的事实、实践、判断与条件"
    || guidance.action === "保留已明确内容，并只确认仍会影响下一步的主体、对象或适用范围";
  if (!genericStructuralGuidance || reasoning.confidence === "LOW") return guidance;
  const noAction = reasoning.priority === "NONE";
  return {
    realNeed: reasoning.keySignal,
    possibility: `已确认内容：${reasoning.situationSummary}。销售判断：${reasoning.businessImplication}。该判断不会写回客户事实。`,
    strategy: noAction
      ? `当前选择 NO_ACTION：${reasoning.noActionReason}。${reasoning.alternativeAction}。`
      : `优先判断：${reasoning.decisionPoint}。${reasoning.risk}。`,
    action: reasoning.nextBestAction
  };
}
