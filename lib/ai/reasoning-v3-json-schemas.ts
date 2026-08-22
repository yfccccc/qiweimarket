const string = { type: "string" } as const;
const confidence = { type: "string", enum: ["LOW", "MEDIUM", "HIGH"] } as const;
const stringArray = { type: "array", items: string } as const;

export const HOLISTIC_INTERPRETATION_V3_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["claims", "businessMeaning", "unknownCodes", "recommendedBehavior", "confidence"],
  properties: {
    claims: { type: "array", minItems: 1, maxItems: 4, items: { type: "object", additionalProperties: false, required: ["text", "kind", "confidence"], properties: {
      text: { type: "string", minLength: 1, maxLength: 160 }, kind: { enum: ["F", "C", "J", "P", "K", "E", "H", "U"] }, confidence: { enum: ["L", "M", "H"] }
    } } },
    businessMeaning: { type: "string", minLength: 1, maxLength: 160 },
    unknownCodes: { type: "array", maxItems: 6, items: { enum: ["ACTOR", "TARGET", "TIME", "SCOPE", "DECISION", "CONDITIONS", "OUTCOME"] } },
    recommendedBehavior: { enum: ["ANSWER", "ASK_CLARIFICATION", "STRUCTURE", "RECORD", "NO_ACTION"] },
    confidence: { enum: ["L", "M", "H"] }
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
  required: ["text", "s"],
  properties: {
    text: { type: "string", minLength: 1, maxLength: 320 },
    s: { type: "array", minItems: 1, maxItems: 6, items: { type: "object", additionalProperties: false, required: ["k", "ids"], properties: {
      k: { enum: ["F", "J", "C", "H"] }, ids: { type: "array", minItems: 1, maxItems: 4, items: string }
    } } }
  }
};
