const string = { type: "string" } as const;
const nullableString = { type: ["string", "null"] } as const;
const confidence = { type: "string", enum: ["LOW", "MEDIUM", "HIGH"] } as const;
const stringArray = { type: "array", items: string } as const;

export const HOLISTIC_INTERPRETATION_V3_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["schemaVersion", "understandingSummary", "evidence", "claims", "unknowns", "ambiguities", "actors", "targets", "temporalContext", "businessMeaning", "possibleNeeds", "recommendedBehavior", "confidence"],
  properties: {
    schemaVersion: { const: "marketclaw.reasoning.v3.shadow.1" },
    understandingSummary: string,
    evidence: { type: "array", items: { type: "object", additionalProperties: false, required: ["id", "source", "sourceId", "text", "start", "end"], properties: {
      id: string, source: { enum: ["UTTERANCE", "CUSTOMER_CONTEXT", "BUSINESS_PACK"] }, sourceId: string, text: string, start: { type: "integer", minimum: 0 }, end: { type: "integer", minimum: 0 }
    } } },
    claims: { type: "array", items: { type: "object", additionalProperties: false, required: ["id", "text", "type", "source", "evidenceRefs", "actor", "target", "temporalStatus", "confidence"], properties: {
      id: string, text: string, type: { enum: ["EXPLICIT_FACT", "CONTEXT_FACT", "SPEAKER_JUDGMENT", "BUSINESS_PRACTICE", "CONSTRAINT", "EXPERIENCE", "HYPOTHESIS", "UNKNOWN"] },
      source: { enum: ["UTTERANCE", "CUSTOMER_CONTEXT", "BUSINESS_PACK"] }, evidenceRefs: stringArray, actor: nullableString, target: nullableString, temporalStatus: nullableString, confidence
    } } },
    unknowns: stringArray,
    ambiguities: stringArray,
    actors: { type: "array", items: { type: "object", additionalProperties: false, required: ["id", "label", "role", "evidenceRefs", "confidence"], properties: {
      id: string, label: string, role: { enum: ["SPEAKER", "QUOTED_SPEAKER", "ACTOR", "TARGET", "UNKNOWN"] }, evidenceRefs: stringArray, confidence
    } } },
    targets: stringArray,
    temporalContext: stringArray,
    businessMeaning: string,
    possibleNeeds: { type: "array", items: { type: "object", additionalProperties: false, required: ["description", "basisClaimIds", "status", "confidence"], properties: {
      description: string, basisClaimIds: stringArray, status: { enum: ["EXPLICIT", "INFERRED", "UNRESOLVED"] }, confidence
    } } },
    recommendedBehavior: { enum: ["ANSWER", "ASK_CLARIFICATION", "STRUCTURE", "RECORD", "NO_ACTION"] },
    confidence
  }
};

export const BUSINESS_REASONING_V3_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["schemaVersion", "primarySignal", "businessImplication", "causalBasisClaimIds", "risk", "opportunity", "decisionPoint", "priority", "nextBestAction", "alternativeAction", "noActionReason", "actionableNeed", "assumptions", "confidence"],
  properties: {
    schemaVersion: { const: "marketclaw.reasoning.v3.shadow.1" },
    primarySignal: string, businessImplication: string, causalBasisClaimIds: stringArray,
    risk: string, opportunity: string, decisionPoint: string,
    priority: { enum: ["NONE", "LOW", "MEDIUM", "HIGH"] },
    nextBestAction: string, alternativeAction: string, noActionReason: string,
    actionableNeed: { anyOf: [
      { type: "null" },
      { type: "object", additionalProperties: false, required: ["description", "needType", "basisClaimIds", "businessApplicability", "confidence"], properties: {
        description: string, needType: string, basisClaimIds: stringArray, businessApplicability: { enum: ["PASS", "FAIL", "UNKNOWN"] }, confidence
      } }
    ] },
    assumptions: { type: "array", items: { type: "object", additionalProperties: false, required: ["text", "basisClaimIds", "conditional", "confidence"], properties: {
      text: string, basisClaimIds: stringArray, conditional: { type: "boolean" }, confidence
    } } },
    confidence
  }
};

export const V3_RESPONSE_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["text", "assertions"],
  properties: {
    text: string,
    assertions: { type: "array", items: { type: "object", additionalProperties: false, required: ["id", "text", "kind", "claimIds"], properties: {
      id: string, text: string, kind: { enum: ["FACT", "JUDGMENT", "CONDITIONAL", "HYPOTHESIS"] }, claimIds: stringArray
    } } }
  }
};
