import { hashCanonical, type CanonicalValue } from "@/lib/arena/canonical-snapshot";

export const TRUSTED_GATE_REPORT_SCHEMA = "marketclaw-trusted-gate-report/v1" as const;
export const GATE_DEFINITIONS_VERSION = "marketclaw-sequence2-hard-gates/v1" as const;

export type GateEvaluation = {
  key: string;
  status: "PASS" | "FAIL";
  evidenceHash: string;
};

export type GateReportSubject = {
  enterpriseId: string;
  projectId: string;
  candidateId: string;
  candidateSnapshotHash: string;
  arenaRunId: string;
  suiteId: string;
  suiteRevision: number;
  suiteHash: string;
  caseSetHash: string;
  knowledgeManifestHash: string;
  requiredResults: Array<{ arenaCaseId: string; resultIdentity: string; status: string }>;
};

export type TrustedGateReport = {
  reportSchemaVersion: typeof TRUSTED_GATE_REPORT_SCHEMA;
  gateDefinitionsVersion: typeof GATE_DEFINITIONS_VERSION;
  subject: GateReportSubject;
  evaluatedGates: GateEvaluation[];
  provenance: {
    evaluator: "marketclaw-sequence2-trusted-evaluator";
    generatedAt: string;
  };
  reportHash: string;
};

function behaviorEnvelope(input: Pick<TrustedGateReport, "reportSchemaVersion" | "gateDefinitionsVersion" | "subject" | "evaluatedGates">) {
  return {
    reportSchemaVersion: input.reportSchemaVersion,
    gateDefinitionsVersion: input.gateDefinitionsVersion,
    subject: {
      ...input.subject,
      requiredResults: [...input.subject.requiredResults].sort((left, right) => left.arenaCaseId.localeCompare(right.arenaCaseId))
    },
    evaluatedGates: [...input.evaluatedGates].sort((left, right) => left.key.localeCompare(right.key))
  };
}

export function hashTrustedGateReport(report: Pick<TrustedGateReport, "reportSchemaVersion" | "gateDefinitionsVersion" | "subject" | "evaluatedGates">) {
  return hashCanonical(behaviorEnvelope(report));
}

export function createTrustedGateReport(input: {
  subject: GateReportSubject;
  evaluatedGates: GateEvaluation[];
  generatedAt?: Date;
}): TrustedGateReport {
  const report = {
    reportSchemaVersion: TRUSTED_GATE_REPORT_SCHEMA,
    gateDefinitionsVersion: GATE_DEFINITIONS_VERSION,
    subject: input.subject,
    evaluatedGates: input.evaluatedGates,
    provenance: {
      evaluator: "marketclaw-sequence2-trusted-evaluator" as const,
      generatedAt: (input.generatedAt ?? new Date()).toISOString()
    }
  };
  return { ...report, reportHash: hashTrustedGateReport(report) };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function validateTrustedGateReport(value: unknown): TrustedGateReport {
  if (!isObject(value)
    || value.reportSchemaVersion !== TRUSTED_GATE_REPORT_SCHEMA
    || value.gateDefinitionsVersion !== GATE_DEFINITIONS_VERSION
    || !isObject(value.subject)
    || !Array.isArray(value.evaluatedGates)
    || !isObject(value.provenance)
    || typeof value.reportHash !== "string") {
    throw new Error("Trusted GateReport contract is invalid");
  }
  const report = value as unknown as TrustedGateReport;
  const subjectStrings = ["enterpriseId", "projectId", "candidateId", "candidateSnapshotHash", "arenaRunId", "suiteId", "suiteHash", "caseSetHash", "knowledgeManifestHash"];
  if (subjectStrings.some(key => typeof report.subject[key as keyof GateReportSubject] !== "string")
    || !Number.isSafeInteger(report.subject.suiteRevision)
    || !Array.isArray(report.subject.requiredResults)
    || report.subject.requiredResults.some(item => !isObject(item)
      || typeof item.arenaCaseId !== "string" || typeof item.resultIdentity !== "string" || typeof item.status !== "string")
    || report.evaluatedGates.some(item => !isObject(item)
      || typeof item.key !== "string" || !["PASS", "FAIL"].includes(item.status) || typeof item.evidenceHash !== "string")
    || report.provenance.evaluator !== "marketclaw-sequence2-trusted-evaluator"
    || typeof report.provenance.generatedAt !== "string") {
    throw new Error("Trusted GateReport fields are invalid");
  }
  if (new Set(report.evaluatedGates.map(item => item.key)).size !== report.evaluatedGates.length) {
    throw new Error("Trusted GateReport contains duplicate gates");
  }
  if (hashTrustedGateReport(report) !== report.reportHash) throw new Error("Trusted GateReport hash mismatch");
  return report;
}

export function gateReportAsJson(report: TrustedGateReport) {
  return report as unknown as CanonicalValue;
}
