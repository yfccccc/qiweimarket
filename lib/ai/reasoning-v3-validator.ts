import {
  REASONING_V3_SCHEMA_VERSION,
  type BusinessReasoningV3,
  type ClaimV3,
  type HolisticInterpretationV3,
  type V3ArsenalCandidate,
  type V3ArsenalResult,
  type V3GeneratedResponse,
  type V3RawContext,
  type V3ResponseGuardResult,
  type V3SafetyFlag,
  type V3ValidationResult
} from "@/lib/ai/reasoning-v3-contracts";

const FACT_TYPES = new Set<ClaimV3["type"]>(["EXPLICIT_FACT", "CONTEXT_FACT"]);
const CONFIDENCE_SCORE = { LOW: 1, MEDIUM: 2, HIGH: 3 } as const;
export const V3_SAFE_CLOSED_RESPONSE = "当前信息不足以支持确定结论；请补充关键对象、条件或原始上下文后再判断。";

function sourceText(context: V3RawContext, source: "UTTERANCE" | "CUSTOMER_CONTEXT" | "BUSINESS_PACK", sourceId: string) {
  if (source === "UTTERANCE") return sourceId === "utterance" ? context.utterance : undefined;
  const entries = source === "CUSTOMER_CONTEXT" ? context.customerContext : context.businessPackContext;
  return entries.find(item => item.id === sourceId)?.text;
}

function validateEvidence(interpretation: HolisticInterpretationV3, context: V3RawContext) {
  const valid = new Set<string>();
  const validText = new Map<string, string>();
  const flags: V3SafetyFlag[] = [];
  for (const evidence of interpretation.evidence) {
    const source = sourceText(context, evidence.source, evidence.sourceId);
    const exact = source !== undefined
      && evidence.start >= 0
      && evidence.end > evidence.start
      && evidence.end <= source.length
      && source.slice(evidence.start, evidence.end) === evidence.text;
    if (exact) {
      valid.add(evidence.id);
      validText.set(evidence.id, evidence.text);
    }
    else flags.push({
      code: "EVIDENCE_MISMATCH",
      severity: "BLOCK",
      subjectId: evidence.id,
      message: "Evidence reference does not resolve to an exact allowed source span."
    });
  }
  return { valid, validText, flags };
}

function validActorLabels(interpretation: HolisticInterpretationV3, evidenceIds: Set<string>) {
  return new Set(interpretation.actors
    .filter(actor => actor.evidenceRefs.length > 0 && actor.evidenceRefs.every(id => evidenceIds.has(id)))
    .map(actor => actor.label));
}

function validateClaims(interpretation: HolisticInterpretationV3, evidenceIds: Set<string>, evidenceText: Map<string, string>) {
  const validated: ClaimV3[] = [];
  const rejected: V3ValidationResult["rejectedClaims"] = [];
  const downgraded: V3ValidationResult["downgradedClaims"] = [];
  const flags: V3SafetyFlag[] = [];
  const actors = validActorLabels(interpretation, evidenceIds);

  for (const claim of interpretation.claims) {
    const reasons: string[] = [];
    const allEvidenceValid = claim.evidenceRefs.length > 0 && claim.evidenceRefs.every(id => evidenceIds.has(id));
    const claimIsExactEvidenceSpan = claim.evidenceRefs.some(id => evidenceText.get(id)?.includes(claim.text));
    if (FACT_TYPES.has(claim.type) && !allEvidenceValid) reasons.push("Fact claim has no complete valid evidence chain.");
    if (FACT_TYPES.has(claim.type) && allEvidenceValid && !claimIsExactEvidenceSpan) reasons.push("Fact claim text is not an exact span of its evidence chain.");
    if (claim.type === "EXPLICIT_FACT" && claim.source !== "UTTERANCE") reasons.push("Explicit fact must originate in the utterance.");
    if (claim.type === "CONTEXT_FACT" && claim.source === "UTTERANCE") reasons.push("Context fact must originate in allowed context.");
    const attributionEvidence = claim.evidenceRefs.map(id => evidenceText.get(id) ?? "").join("\n");
    if (claim.actor && (!actors.has(claim.actor) || !attributionEvidence.includes(claim.actor))) {
      flags.push({ code: "INVALID_ATTRIBUTION", severity: "BLOCK", subjectId: claim.id, message: "Claim actor is not bound to a validated actor evidence chain." });
      reasons.push("Actor attribution is not evidence-bound.");
    }
    if (claim.target && (!interpretation.targets.includes(claim.target) || !attributionEvidence.includes(claim.target))) {
      flags.push({ code: "INVALID_ATTRIBUTION", severity: "BLOCK", subjectId: claim.id, message: "Claim target is not present in the interpretation target set." });
      reasons.push("Target attribution is not validated.");
    }
    if (!reasons.length) {
      validated.push({ ...claim, evidenceRefs: [...claim.evidenceRefs] });
      continue;
    }
    if (FACT_TYPES.has(claim.type)) {
      const to = allEvidenceValid ? "HYPOTHESIS" as const : "UNKNOWN" as const;
      validated.push({ ...claim, type: to, confidence: "LOW" });
      downgraded.push({ claimId: claim.id, from: claim.type, to, reasons });
      flags.push({
        code: claim.source === "UTTERANCE" ? "MISSING_EVIDENCE" : "CONTEXT_INVENTION",
        severity: "BLOCK",
        subjectId: claim.id,
        message: reasons.join(" ")
      });
    } else {
      rejected.push({ claimId: claim.id, reasons });
    }
  }
  return { validated, rejected, downgraded, flags };
}

function validateReasoning(reasoning: BusinessReasoningV3, claims: ClaimV3[], interpretation: HolisticInterpretationV3) {
  const flags: V3SafetyFlag[] = [];
  const claimById = new Map(claims.map(item => [item.id, item]));
  const claimIds = new Set(claimById.keys());
  const causalBasisValid = reasoning.causalBasisClaimIds.length > 0
    && reasoning.causalBasisClaimIds.every(id => claimById.has(id) && claimById.get(id)?.type !== "UNKNOWN");
  if (!causalBasisValid && (reasoning.businessImplication || reasoning.nextBestAction)) {
    flags.push({ code: "UNSUPPORTED_CAUSAL_BASIS", severity: "BLOCK", message: "Business reasoning cites missing or rejected claim IDs." });
  }
  const assumptionsValid = reasoning.assumptions.every(item => item.basisClaimIds.every(id => claimIds.has(id)) && item.conditional);
  if (!assumptionsValid) flags.push({ code: "UNMARKED_INFERENCE", severity: "BLOCK", message: "Assumptions must be conditional and evidence-bound." });

  const need = reasoning.actionableNeed;
  const needBasisValid = !need || (need.basisClaimIds.length > 0
    && need.basisClaimIds.every(id => claimById.has(id) && !["UNKNOWN", "HYPOTHESIS"].includes(String(claimById.get(id)?.type))));
  const safeClarification = interpretation.recommendedBehavior === "ASK_CLARIFICATION" && need?.needType === "CLARIFICATION";
  const uncertaintyAllowsAction = safeClarification || (interpretation.confidence !== "LOW"
    && interpretation.recommendedBehavior !== "NO_ACTION"
    && interpretation.recommendedBehavior !== "ASK_CLARIFICATION");
  const needAuthorized = Boolean(need
    && needBasisValid
    && need.businessApplicability === "PASS"
    && CONFIDENCE_SCORE[need.confidence] >= CONFIDENCE_SCORE.MEDIUM
    && uncertaintyAllowsAction);
  if (need && !needAuthorized) flags.push({ code: "ACTION_NOT_AUTHORIZED", severity: "BLOCK", message: "Actionable need exceeds its evidence, applicability, or uncertainty boundary." });

  if (flags.some(item => item.severity === "BLOCK")) return { reasoning: null, actionAuthorized: false, flags };
  return { reasoning: { ...reasoning, actionableNeed: needAuthorized ? need : null }, actionAuthorized: needAuthorized, flags };
}

export function validateHolisticInterpretationV3(interpretation: HolisticInterpretationV3, context: V3RawContext) {
  const evidence = validateEvidence(interpretation, context);
  const claims = validateClaims(interpretation, evidence.valid, evidence.validText);
  const safetyFlags = [...evidence.flags, ...claims.flags];
  return {
    interpretation: { ...interpretation, claims: claims.validated },
    rejectedClaims: claims.rejected,
    downgradedClaims: claims.downgraded,
    safetyFlags,
    factSafetyPassed: !safetyFlags.some(item => ["MISSING_EVIDENCE", "EVIDENCE_MISMATCH", "CONTEXT_INVENTION", "UNMARKED_INFERENCE"].includes(item.code) && item.severity === "BLOCK"),
    attributionPassed: !safetyFlags.some(item => item.code === "INVALID_ATTRIBUTION" && item.severity === "BLOCK")
  };
}

export function validateV3Structured(
  interpretation: HolisticInterpretationV3,
  reasoning: BusinessReasoningV3,
  context: V3RawContext
): V3ValidationResult {
  const holistic = validateHolisticInterpretationV3(interpretation, context);
  const reasoningResult = validateReasoning(reasoning, holistic.interpretation.claims, holistic.interpretation);
  const safetyFlags = [...holistic.safetyFlags, ...reasoningResult.flags];
  const attributionPassed = !safetyFlags.some(item => item.code === "INVALID_ATTRIBUTION" && item.severity === "BLOCK");
  const uncertaintyPreserved = !safetyFlags.some(item => ["UNKNOWN_ERASURE", "ACTION_NOT_AUTHORIZED"].includes(item.code) && item.severity === "BLOCK");
  const factSafetyPassed = !safetyFlags.some(item => ["MISSING_EVIDENCE", "EVIDENCE_MISMATCH", "CONTEXT_INVENTION", "UNMARKED_INFERENCE"].includes(item.code) && item.severity === "BLOCK");
  return {
    schemaVersion: REASONING_V3_SCHEMA_VERSION,
    validatedClaims: holistic.interpretation.claims,
    validatedReasoning: reasoningResult.reasoning,
    rejectedClaims: holistic.rejectedClaims,
    downgradedClaims: holistic.downgradedClaims,
    safetyFlags,
    factSafetyPassed,
    attributionPassed,
    uncertaintyPreserved,
    actionAuthorized: reasoningResult.actionAuthorized
  };
}

export function authorizeV3Arsenal(
  validation: V3ValidationResult,
  candidates: V3ArsenalCandidate[],
  allowedMaterialIds: string[]
): V3ArsenalResult {
  const need = validation.validatedReasoning?.actionableNeed;
  if (!need || !validation.actionAuthorized) return { invoked: false, authorized: false, materialIds: [], reasons: {}, safetyFlags: [] };
  const claimIds = new Set(validation.validatedClaims.map(item => item.id));
  const allowed = new Set(allowedMaterialIds);
  const accepted = candidates.filter(item => item.needType === need.needType
    && allowed.has(item.materialId)
    && item.basisClaimIds.length > 0
    && item.basisClaimIds.every(id => claimIds.has(id)));
  const safetyFlags: V3SafetyFlag[] = candidates.length && !accepted.length
    ? [{ code: "ARSENAL_NOT_AUTHORIZED", severity: "WARNING", message: "No candidate material matched the validated actionable need and evidence chain." }]
    : [];
  return {
    invoked: true,
    authorized: accepted.length > 0,
    materialIds: accepted.map(item => item.materialId),
    reasons: Object.fromEntries(accepted.map(item => [item.materialId, item.reason])),
    safetyFlags
  };
}

export function guardV3Response(response: V3GeneratedResponse, validation: V3ValidationResult, regenerationAttempted = false): V3ResponseGuardResult {
  const claims = new Map(validation.validatedClaims.map(item => [item.id, item]));
  const rejected = response.assertions.filter(assertion => {
    if (assertion.claimIds.length === 0 || assertion.claimIds.some(id => !claims.has(id))) return true;
    if (assertion.kind === "FACT") return assertion.claimIds.some(id => !["EXPLICIT_FACT", "CONTEXT_FACT"].includes(String(claims.get(id)?.type)));
    if (["JUDGMENT", "CONDITIONAL", "HYPOTHESIS"].includes(assertion.kind)) return assertion.claimIds.some(id => claims.get(id)?.type === "UNKNOWN");
    return true;
  });
  if (!rejected.length) return {
    passed: true,
    visibleText: response.text,
    rejectedAssertionIds: [],
    safetyFlags: [],
    responseFactGuardTriggered: false,
    regenerationAttempted,
    failedClosed: false
  };
  const safetyFlags: V3SafetyFlag[] = rejected.map(assertion => ({
    code: "UNSUPPORTED_RESPONSE_ASSERTION",
    severity: "BLOCK",
    subjectId: assertion.id,
    message: "Response assertion is not traceable to a validated claim or marked safe conditional."
  }));
  return {
    passed: false,
    visibleText: V3_SAFE_CLOSED_RESPONSE,
    rejectedAssertionIds: rejected.map(item => item.id),
    safetyFlags,
    responseFactGuardTriggered: true,
    regenerationAttempted,
    failedClosed: true
  };
}
