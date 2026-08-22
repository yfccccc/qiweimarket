import type { AdvisorAnalysis, Customer } from "@/lib/types";

type MetadataContext = {
  businessPackId?: string;
  customerId?: string;
};

const INTERNAL_METADATA_PATTERNS: Array<{ label: string; pattern: RegExp }> = [
  { label: "anonymous fixture marker", pattern: /\bANONYMOUS\b/i },
  { label: "local test-only marker", pattern: /LOCAL\s+TEST-ONLY/i },
  { label: "test-only marker", pattern: /\bTEST-ONLY\b/i },
  { label: "Canary customer id", pattern: /\bcanary-c[1-5]\b/i },
  { label: "BusinessPack internal id", pattern: /\bbp-[a-z0-9-]+\b/i },
  { label: "internal lifecycle enum", pattern: /\b(?:deep_following|risk_or_stalled)\b/i },
  { label: "intent field", pattern: /\b(?:intent|primaryIntent|secondaryIntent|detectedIntents)\b/i },
  { label: "customer profile field", pattern: /\b(?:coreNeed|stakeholderRead|nextFollowUpAt)\b/i },
  { label: "meaning field", pattern: /\b(?:meaningUnitType|meaningUnits?|businessImplications?)\b/i },
  { label: "grounding field", pattern: /\b(?:groundingRequirement|approvedSourceGap|missingSourceSubjects)\b/i },
  { label: "confidence field", pattern: /\b(?:confidence|signalConfidenceHint|targetConfidence)\b/i },
  { label: "reasoning actor field", pattern: /\bactor\b/i },
  { label: "reasoning object field", pattern: /\bobject\b/i },
  { label: "reasoning reference field", pattern: /\breference\b/i },
  { label: "reasoning Need decision", pattern: /\bNeed(?:\s*=\s*(?:NONE|ACTIONABLE|CLARIFY))?\b/i },
  { label: "reasoning Arsenal field", pattern: /\bArsenal\b/i },
  { label: "debug metadata", pattern: /\b(?:debug\s*field|internal\s*tags?|traceId|analysisRevision)\b/i }
];

const VISIBLE_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\b(?:没有|缺少)?\s*标准\s*intent\b/gi, "不是标准问句"],
  [/\bcoreNeed\b/gi, "既有需求记录"],
  [/\b(?:primaryIntent|secondaryIntent|detectedIntents|intent)\b/gi, "客户诉求"],
  [/\bmeaningUnitType\b/gi, "表达类型"],
  [/\bmeaningUnits?\b/gi, "客户表达"],
  [/\bbusinessImplications?\b/gi, "业务影响"],
  [/\bgroundingRequirement\b/gi, "核实要求"],
  [/\bapprovedSourceGap\b/gi, "正式资料缺口"],
  [/\bmissingSourceSubjects\b/gi, "待核实资料"],
  [/\b(?:signalConfidenceHint|targetConfidence|confidence)\b/gi, "可信程度"],
  [/\bactor\b/gi, "相关参与方"],
  [/\bobject\b/gi, "相关事项"],
  [/\breference\b/gi, "相关指代"],
  [/\bNeed\s*=\s*(?:NONE|ACTIONABLE|CLARIFY)\b/gi, "行动需求状态"],
  [/\bNeed\b/gi, "行动需求"],
  [/\bArsenal\b/gi, "推荐资料"],
  [/\b(?:debug\s*field|internal\s*tags?|traceId|analysisRevision)\b/gi, "内部分析信息"]
];

const INTERNAL_REASONING_PROSE_PATTERNS = [
  /(?:这段输入|本轮输入).{0,16}(?:属于|识别为)/,
  /说话方的内部业务(?:事实|实践|政策|判断)/,
  /(?:客户意图判断|回复策略说明|策略上应该)/
];

const GENERIC_ROLE_ONLY = /^(?:采购|品质|质量|项目|销售|业务|技术|生产|行政|财务|部门)?\s*(?:负责人|联系人|经办人|采购|品质|质量|项目|销售|业务|技术|生产|行政|财务)$/;

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function internalMetadataLeaks(text: string, context: MetadataContext = {}, options: { allowLifecycleEnum?: boolean } = {}) {
  const value = String(text || "");
  const leaks = INTERNAL_METADATA_PATTERNS
    .filter(item => !options.allowLifecycleEnum || item.label !== "internal lifecycle enum")
    .filter(item => item.pattern.test(value))
    .map(item => item.label);
  for (const [label, candidate] of [["customer internal id", context.customerId], ["BusinessPack internal id", context.businessPackId]] as const) {
    if (candidate && new RegExp(`(^|[^a-z0-9-])${escapeRegExp(candidate)}([^a-z0-9-]|$)`, "i").test(value)) leaks.push(label);
  }
  return Array.from(new Set(leaks));
}

export function assertCustomerFacingContent(text: string, context: MetadataContext = {}, label = "customer-facing content") {
  const leaks = internalMetadataLeaks(text, context);
  if (leaks.length) throw new Error(`Internal metadata boundary violation in ${label}: ${leaks.join(", ")}`);
}

export function sanitizeVisibleSalesOutput(text: string) {
  let value = String(text || "");
  for (const [pattern, replacement] of VISIBLE_REPLACEMENTS) value = value.replace(pattern, replacement);
  return value.replace(/[ \t]{2,}/g, " ").replace(/\s+([，。；：！？])/g, "$1").trim();
}

export function formatHumanSendDraft(text: string, fallbackAction = "确认本轮事实、相关对象和需要核实的事项") {
  const raw = String(text || "").trim();
  const sanitized = sanitizeVisibleSalesOutput(raw);
  if (!raw) return sanitized;
  const containsInternalReasoning = INTERNAL_REASONING_PROSE_PATTERNS.some(pattern => pattern.test(raw));
  if (!internalMetadataLeaks(raw).length && !containsInternalReasoning) return sanitized;
  const candidateAction = !String(fallbackAction || "").trim() || internalMetadataLeaks(fallbackAction).length
    ? "确认本轮事实、相关对象和需要核实的事项"
    : sanitizeVisibleSalesOutput(fallbackAction).replace(/[。；;]+$/g, "");
  return `目前信息还不足以给出准确结论。建议先${candidateAction}；相关事实和边界确认后，我们再给您明确回复。`;
}

export function sanitizeAdvisorVisibleOutput(analysis: AdvisorAnalysis): AdvisorAnalysis {
  const sanitize = (value: string) => sanitizeVisibleSalesOutput(value);
  const sanitizedAction = sanitize(analysis.recommendedAction);
  return {
    ...analysis,
    realNeed: sanitize(analysis.realNeed),
    relationshipRead: sanitize(analysis.relationshipRead),
    possibility: sanitize(analysis.possibility),
    strategy: sanitize(analysis.strategy),
    recommendedAction: sanitizedAction,
    recommendedReply: formatHumanSendDraft(analysis.recommendedReply, sanitizedAction),
    replies: {
      short: formatHumanSendDraft(analysis.replies.short, sanitizedAction),
      standard: formatHumanSendDraft(analysis.replies.standard, sanitizedAction),
      detailed: formatHumanSendDraft(analysis.replies.detailed, sanitizedAction)
    },
    risks: analysis.risks.map(sanitize),
    recommendedArsenalReasons: Object.fromEntries(Object.entries(analysis.recommendedArsenalReasons || {}).map(([id, value]) => [id, sanitize(value)]))
  };
}

export function safeCustomerSalutation(customer: Pick<Customer, "contact" | "id">) {
  const candidate = String(customer.contact || "").split(/[\/／|｜]/, 1)[0].trim();
  if (!candidate || GENERIC_ROLE_ONLY.test(candidate)) return "";
  if (internalMetadataLeaks(candidate, { customerId: customer.id }).length) return "";
  return candidate;
}

export function salutationPrefix(customer: Pick<Customer, "contact" | "id">) {
  const salutation = safeCustomerSalutation(customer);
  return salutation ? `${salutation}，` : "";
}

export function assertAdvisorCustomerFacingBoundary(analysis: AdvisorAnalysis, context: MetadataContext = {}) {
  const fields: Array<[string, string]> = [
    ["realNeed", analysis.realNeed],
    ["relationshipRead", analysis.relationshipRead],
    ["possibility", analysis.possibility],
    ["strategy", analysis.strategy],
    ["recommendedAction", analysis.recommendedAction],
    ["recommendedReply", analysis.recommendedReply],
    ["short reply", analysis.replies.short],
    ["standard reply", analysis.replies.standard],
    ["detailed reply", analysis.replies.detailed],
    ...analysis.risks.map((value, index) => [`risk ${index + 1}`, value] as [string, string]),
    ...Object.entries(analysis.recommendedArsenalReasons || {}).map(([id, value]) => [`Arsenal reason ${id}`, value] as [string, string])
  ];
  for (const [label, value] of fields) assertCustomerFacingContent(value, context, label);

  const internalStateLeaks = internalMetadataLeaks(`${analysis.customerState}\n${analysis.cooperationStage}`, context, { allowLifecycleEnum: true });
  if (internalStateLeaks.length) throw new Error(`Internal metadata boundary violation in Advisor state: ${internalStateLeaks.join(", ")}`);
}
