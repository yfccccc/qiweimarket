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
  { label: "internal lifecycle enum", pattern: /\b(?:deep_following|risk_or_stalled)\b/i }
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
