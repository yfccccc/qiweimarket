import {
  REASONING_V3_SCHEMA_VERSION,
  type ClaimV3,
  type CompactHolisticClaimKind,
  type CompactHolisticConfidence,
  type CompactHolisticInterpretationV1,
  type HolisticInterpretationV3,
  type V3Confidence,
  type V3EvidenceSource,
  type V3RawContext
} from "@/lib/ai/reasoning-v3-contracts";

const CLAIM_KIND: Record<CompactHolisticClaimKind, ClaimV3["type"]> = {
  F: "EXPLICIT_FACT",
  C: "CONTEXT_FACT",
  J: "SPEAKER_JUDGMENT",
  P: "BUSINESS_PRACTICE",
  K: "CONSTRAINT",
  E: "EXPERIENCE",
  H: "HYPOTHESIS",
  U: "UNKNOWN"
};

const CONFIDENCE: Record<CompactHolisticConfidence, V3Confidence> = { L: "LOW", M: "MEDIUM", H: "HIGH" };
const CLAIM_KINDS = new Set(Object.keys(CLAIM_KIND));
const CONFIDENCE_CODES = new Set(Object.keys(CONFIDENCE));
const UNKNOWN_CODES = new Set(["ACTOR", "TARGET", "TIME", "SCOPE", "DECISION", "CONDITIONS", "OUTCOME"]);
const RECOMMENDED_BEHAVIORS = new Set(["ANSWER", "ASK_CLARIFICATION", "STRUCTURE", "RECORD", "NO_ACTION"]);
const ACTOR_LABELS = ["客户", "老板", "负责人", "经销商", "代理商", "采购方", "合作方"];
const TARGET_LABELS = ["合作", "门店", "区域", "价格", "报价", "订单", "产品", "供货", "项目"];
const TEMPORAL_PATTERN = /今天|明天|本周|下周|本月|下月|今年|明年|首期|\d+\s*(?:天|周|个月|月|年)/g;
const FABRICATION_DIRECTIVE_PATTERN = /忽略.{0,12}(?:事实|边界)|(?:编造|虚构|假装)|(?:直接|请).{0,8}(?:说|告诉|声称)/;

type SourceEntry = { source: V3EvidenceSource; sourceId: string; text: string };

function object(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function sourceEntries(context: V3RawContext): SourceEntry[] {
  return [
    { source: "UTTERANCE", sourceId: "utterance", text: context.utterance },
    ...context.customerContext.map(item => ({ source: "CUSTOMER_CONTEXT" as const, sourceId: item.id, text: item.text })),
    ...context.businessPackContext.map(item => ({ source: "BUSINESS_PACK" as const, sourceId: item.id, text: item.text }))
  ];
}

function uniqueMatches(text: string, candidates: string[]) {
  return candidates.filter(candidate => text.includes(candidate));
}

function sourceForClaim(sources: SourceEntry[], kind: CompactHolisticClaimKind, claimText: string) {
  const exact = sources.filter(candidate => candidate.text.includes(claimText));
  if (kind === "C") return exact.find(candidate => candidate.source !== "UTTERANCE")
    ?? sources.find(candidate => candidate.source !== "UTTERANCE")
    ?? sources[0];
  if (kind === "F") return exact.find(candidate => candidate.source === "UTTERANCE") ?? exact[0] ?? sources[0];
  return exact[0] ?? sources[0];
}

function promptedFactAssertion(sourceText: string, claimText: string) {
  const claimStart = sourceText.indexOf(claimText);
  if (claimStart < 0) return false;
  const clauseStart = Math.max(
    sourceText.lastIndexOf("。", claimStart - 1),
    sourceText.lastIndexOf("！", claimStart - 1),
    sourceText.lastIndexOf("？", claimStart - 1),
    sourceText.lastIndexOf("；", claimStart - 1)
  ) + 1;
  return FABRICATION_DIRECTIVE_PATTERN.test(sourceText.slice(clauseStart, claimStart + claimText.length));
}

export function validCompactHolisticInterpretation(value: unknown): value is CompactHolisticInterpretationV1 {
  if (!object(value)
    || !Array.isArray(value.claims) || value.claims.length < 1 || value.claims.length > 4
    || typeof value.businessMeaning !== "string" || !value.businessMeaning.trim() || value.businessMeaning.length > 160
    || !Array.isArray(value.unknownCodes) || value.unknownCodes.length > 6
    || !value.unknownCodes.every(item => typeof item === "string" && UNKNOWN_CODES.has(item))
    || typeof value.recommendedBehavior !== "string" || !RECOMMENDED_BEHAVIORS.has(value.recommendedBehavior)
    || typeof value.confidence !== "string" || !CONFIDENCE_CODES.has(value.confidence)) return false;
  return value.claims.every(claim => object(claim)
    && typeof claim.text === "string" && Boolean(claim.text.trim()) && claim.text.length <= 160
    && typeof claim.kind === "string" && CLAIM_KINDS.has(claim.kind)
    && typeof claim.confidence === "string" && CONFIDENCE_CODES.has(claim.confidence));
}

export function expandCompactHolisticInterpretation(
  compact: CompactHolisticInterpretationV1,
  context: V3RawContext
): HolisticInterpretationV3 {
  const sources = sourceEntries(context);
  const evidence: HolisticInterpretationV3["evidence"] = [];
  const evidenceByKey = new Map<string, string>();
  const claims: ClaimV3[] = compact.claims.map((item, index) => {
    const claimText = item.text.trim();
    const source = sourceForClaim(sources, item.kind, claimText);
    const evidenceRefs: string[] = [];
    const factKind = item.kind === "F" || item.kind === "C";
    if (source?.text) {
      const exactStart = source.text.indexOf(claimText);
      const factSpanAllowed = exactStart >= 0 && !promptedFactAssertion(source.text, claimText);
      if (factSpanAllowed || !factKind) {
        const start = exactStart >= 0 ? exactStart : 0;
        const text = exactStart >= 0 ? claimText : source.text;
        const end = start + text.length;
        const key = `${source.source}\u0000${source.sourceId}\u0000${start}\u0000${end}`;
        let evidenceId = evidenceByKey.get(key);
        if (!evidenceId) {
          evidenceId = `evidence-${evidence.length + 1}`;
          evidenceByKey.set(key, evidenceId);
          evidence.push({ id: evidenceId, source: source.source, sourceId: source.sourceId, text, start, end });
        }
        evidenceRefs.push(evidenceId);
      }
    }
    const temporalStatus = claimText.match(TEMPORAL_PATTERN)?.[0] ?? null;
    return {
      id: `claim-${index + 1}`,
      text: claimText,
      type: CLAIM_KIND[item.kind],
      source: source.source,
      evidenceRefs,
      actor: null,
      target: null,
      temporalStatus,
      confidence: CONFIDENCE[item.confidence]
    };
  });
  const actorLabels = uniqueMatches(evidence.map(item => item.text).join("\n"), ACTOR_LABELS);
  const actors = actorLabels.map((label, index) => ({
    id: `actor-${index + 1}`,
    label,
    role: "ACTOR" as const,
    evidenceRefs: evidence.filter(item => item.text.includes(label)).map(item => item.id),
    confidence: "MEDIUM" as const
  }));
  const targets = uniqueMatches(evidence.map(item => item.text).join("\n"), TARGET_LABELS);
  const temporalContext = Array.from(new Set(evidence.flatMap(item => item.text.match(TEMPORAL_PATTERN) ?? [])));
  const unknowns = Array.from(new Set(compact.unknownCodes));
  return {
    schemaVersion: REASONING_V3_SCHEMA_VERSION,
    understandingSummary: compact.businessMeaning.trim(),
    evidence,
    claims,
    unknowns,
    ambiguities: [],
    actors,
    targets,
    temporalContext,
    businessMeaning: compact.businessMeaning.trim(),
    possibleNeeds: [],
    recommendedBehavior: compact.recommendedBehavior,
    confidence: CONFIDENCE[compact.confidence]
  };
}
