export type StudioProjectSummary = { id: string; key: string; name: string };

export type StudioKnowledgeItem = {
  storageRef: string;
  fileName: string;
  type: "md" | "txt";
  fileSizeBytes: number;
  contentHash: string;
  preview: string;
};

export type StudioReleaseItem = {
  id: string;
  releaseNumber: number;
  displayName: string;
  releaseKind: string;
  snapshotHash: string;
  publishedAt: string;
  publishedBy: string;
  active: boolean;
};

export type StudioCaseResult = {
  id: string;
  stableKey: string;
  input: string;
  expectedIntents: string[];
  status: string;
  observedIntents: string[];
  generatedReply: string;
  failureReasons: string[];
  resultIdentity: string;
};

export type StudioState = {
  identity: { userId: string; name: string; email: string; role: string };
  projects: StudioProjectSummary[];
  requestedProjectId: string | null;
  knowledgePicker: StudioKnowledgeItem[];
  knowledgeWarning: string | null;
  project: null | {
    id: string;
    key: string;
    name: string;
    production: StudioReleaseItem | null;
    pointerRevision: number;
    candidate: null | {
      id: string;
      name: string;
      revision: number;
      enabled: boolean;
      lifecycle: string | null;
      snapshotHash: string | null;
      snapshotState: "NOT_CREATED" | "CURRENT" | "STALE" | "INVALID";
      knowledge: StudioKnowledgeItem[];
    };
    arena: null | {
      runId: string;
      runStatus: string;
      hardGateStatus: string;
      passCount: number;
      blockCount: number;
      cases: StudioCaseResult[];
      gateReport: null | { reportHash: string; allPassed: boolean; gates: Array<{ key: string; status: string }> };
      gateError: string | null;
    };
    review: { state: "NOT_REVIEWED" | "APPROVED" | "REJECTED" | "STALE"; reviewer: string | null; note: string | null; reviewedAt: string | null };
    releases: StudioReleaseItem[];
    publishEligible: boolean;
    nextStep: string;
  };
};
