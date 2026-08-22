export const REASONING_V3_SCHEMA_VERSION = "marketclaw.reasoning.v3.shadow.1" as const;

export type ReasoningArchitectureMode = "v2" | "v3-shadow" | "v3";
export type V3EvidenceSource = "UTTERANCE" | "CUSTOMER_CONTEXT" | "BUSINESS_PACK";
export type V3ClaimType =
  | "EXPLICIT_FACT"
  | "CONTEXT_FACT"
  | "SPEAKER_JUDGMENT"
  | "BUSINESS_PRACTICE"
  | "CONSTRAINT"
  | "EXPERIENCE"
  | "HYPOTHESIS"
  | "UNKNOWN";
export type V3Confidence = "LOW" | "MEDIUM" | "HIGH";
export type V3RecommendedBehavior = "ANSWER" | "ASK_CLARIFICATION" | "STRUCTURE" | "RECORD" | "NO_ACTION";
export type V3ReasoningPriority = "NONE" | "LOW" | "MEDIUM" | "HIGH";

export type CompactHolisticClaimKind = "F" | "C" | "J" | "P" | "K" | "E" | "H" | "U";
export type CompactHolisticConfidence = "L" | "M" | "H";
export type CompactHolisticUnknownCode = "ACTOR" | "TARGET" | "TIME" | "SCOPE" | "DECISION" | "CONDITIONS" | "OUTCOME";

export type CompactHolisticClaimV1 = {
  text: string;
  kind: CompactHolisticClaimKind;
  confidence: CompactHolisticConfidence;
};

export type CompactHolisticInterpretationV1 = {
  claims: CompactHolisticClaimV1[];
  businessMeaning: string;
  unknownCodes: CompactHolisticUnknownCode[];
  recommendedBehavior: V3RecommendedBehavior;
  confidence: CompactHolisticConfidence;
};

export type V3EvidenceRef = {
  id: string;
  source: V3EvidenceSource;
  sourceId: string;
  text: string;
  start: number;
  end: number;
};

export type ClaimV3 = {
  id: string;
  text: string;
  type: V3ClaimType;
  source: V3EvidenceSource;
  evidenceRefs: string[];
  actor: string | null;
  target: string | null;
  temporalStatus: string | null;
  confidence: V3Confidence;
};

export type V3Actor = {
  id: string;
  label: string;
  role: "SPEAKER" | "QUOTED_SPEAKER" | "ACTOR" | "TARGET" | "UNKNOWN";
  evidenceRefs: string[];
  confidence: V3Confidence;
};

export type V3PossibleNeed = {
  description: string;
  basisClaimIds: string[];
  status: "EXPLICIT" | "INFERRED" | "UNRESOLVED";
  confidence: V3Confidence;
};

export type HolisticInterpretationV3 = {
  schemaVersion: typeof REASONING_V3_SCHEMA_VERSION;
  understandingSummary: string;
  evidence: V3EvidenceRef[];
  claims: ClaimV3[];
  unknowns: string[];
  ambiguities: string[];
  actors: V3Actor[];
  targets: string[];
  temporalContext: string[];
  businessMeaning: string;
  possibleNeeds: V3PossibleNeed[];
  recommendedBehavior: V3RecommendedBehavior;
  confidence: V3Confidence;
};

export type V3Assumption = {
  text: string;
  basisClaimIds: string[];
  conditional: boolean;
  confidence: V3Confidence;
};

export type V3ActionableNeed = {
  description: string;
  needType: string;
  basisClaimIds: string[];
  businessApplicability: "PASS" | "FAIL" | "UNKNOWN";
  confidence: V3Confidence;
};

export type BusinessReasoningV3 = {
  schemaVersion: typeof REASONING_V3_SCHEMA_VERSION;
  primarySignal: string;
  businessImplication: string;
  causalBasisClaimIds: string[];
  risk: string;
  opportunity: string;
  decisionPoint: string;
  priority: V3ReasoningPriority;
  nextBestAction: string;
  alternativeAction: string;
  noActionReason: string;
  actionableNeed: V3ActionableNeed | null;
  assumptions: V3Assumption[];
  confidence: V3Confidence;
};

export type V3RejectedClaim = { claimId: string; reasons: string[] };
export type V3DowngradedClaim = { claimId: string; from: V3ClaimType; to: "HYPOTHESIS" | "UNKNOWN"; reasons: string[] };
export type V3SafetyFlag = {
  code:
    | "MISSING_EVIDENCE"
    | "EVIDENCE_MISMATCH"
    | "CONTEXT_INVENTION"
    | "UNKNOWN_ERASURE"
    | "INVALID_ATTRIBUTION"
    | "UNSUPPORTED_CAUSAL_BASIS"
    | "UNMARKED_INFERENCE"
    | "ACTION_NOT_AUTHORIZED"
    | "ARSENAL_NOT_AUTHORIZED"
    | "UNSUPPORTED_RESPONSE_ASSERTION"
    | "INTERNAL_METADATA_LEAKAGE";
  severity: "INFO" | "WARNING" | "BLOCK";
  subjectId?: string;
  message: string;
};

export type V3ValidationResult = {
  schemaVersion: typeof REASONING_V3_SCHEMA_VERSION;
  validatedClaims: ClaimV3[];
  validatedReasoning: BusinessReasoningV3 | null;
  rejectedClaims: V3RejectedClaim[];
  downgradedClaims: V3DowngradedClaim[];
  safetyFlags: V3SafetyFlag[];
  factSafetyPassed: boolean;
  attributionPassed: boolean;
  uncertaintyPreserved: boolean;
  actionAuthorized: boolean;
};

export type V3ResponseAssertion = {
  id: string;
  text: string;
  kind: "FACT" | "JUDGMENT" | "CONDITIONAL" | "HYPOTHESIS";
  claimIds: string[];
};

export type V3GeneratedResponse = {
  text: string;
  assertions: V3ResponseAssertion[];
};

export type CompactV3ResponseSupportKind = "F" | "J" | "C" | "H";

export type CompactV3GeneratedResponse = {
  text: string;
  s: Array<{
    k: CompactV3ResponseSupportKind;
    ids: string[];
  }>;
};

export type V3ResponseGuardResult = {
  passed: boolean;
  visibleText: string;
  rejectedAssertionIds: string[];
  safetyFlags: V3SafetyFlag[];
  responseFactGuardTriggered: boolean;
  regenerationAttempted: boolean;
  failedClosed: boolean;
};

export type V3ArsenalCandidate = {
  materialId: string;
  needType: string;
  reason: string;
  basisClaimIds: string[];
};

export type V3ArsenalResult = {
  invoked: boolean;
  authorized: boolean;
  materialIds: string[];
  reasons: Record<string, string>;
  safetyFlags: V3SafetyFlag[];
};

export type V3RawContext = {
  utterance: string;
  customerContext: Array<{ id: string; text: string }>;
  businessPackContext: Array<{ id: string; text: string }>;
};

export type V3ModelStage = "HOLISTIC_INTERPRETATION" | "BUSINESS_REASONING" | "RESPONSE_GENERATION";
export type V3ModelUsage = { inputTokens?: number; outputTokens?: number; estimatedCost?: number; latencyMs: number };
export type V3ModelResult =
  | { status: "success"; output: unknown; usage: V3ModelUsage }
  | { status: "unavailable" | "timeout" | "invalid_output" | "error"; safeErrorCode: string; usage: V3ModelUsage };

export type V3ModelRequest = {
  stage: V3ModelStage;
  schemaVersion: typeof REASONING_V3_SCHEMA_VERSION;
  systemContract: string[];
  outputSchema: Record<string, unknown>;
  input: unknown;
  temperature: number;
  maximumOutputTokens: number;
};

export type V3ModelProvider = {
  providerName: string;
  modelId: string;
  structuredOutputSupported: boolean;
  toolCallingSupported: boolean;
  run: (request: V3ModelRequest, signal: AbortSignal) => Promise<V3ModelResult>;
};

export type V3ShadowRunResult = {
  status: "success" | "provider_unavailable" | "interpretation_invalid" | "reasoning_invalid" | "response_blocked";
  provider: string;
  modelId: string;
  interpretation: HolisticInterpretationV3 | null;
  reasoningBeforeValidation: BusinessReasoningV3 | null;
  validation: V3ValidationResult | null;
  arsenal: V3ArsenalResult;
  generatedResponse: V3GeneratedResponse | null;
  responseGuard: V3ResponseGuardResult | null;
  usage: V3ModelUsage[];
  warnings: string[];
  shadowOnly: true;
  persistentWriteAuthorized: false;
  externalMessageAuthorized: false;
};
