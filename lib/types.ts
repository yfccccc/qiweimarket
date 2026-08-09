export type CustomerStage = "new" | "deep_following" | "risk_or_stalled";
export type ReplyMode = "short" | "standard" | "detailed";
export type Channel = "web" | "wecom";
export type SalesIntent = "investment_concern" | "delay_impact" | "pilot_start" | "timeline_question" | "blocker_question" | "ownership_question";

export type SalesSignals = {
  investmentResistance: boolean;
  investmentResistanceType?: "cost" | "timing" | "necessity" | "roi";
  delayIntent: boolean;
  urgencyLevel?: "low" | "medium" | "high";
  pilotIntent: boolean;
  pilotScope?: string;
  timelineIntent: boolean;
  timelineQuestionType?: "overall_duration" | "milestone" | "deadline_feasibility" | "speed";
  blockerIntent: boolean;
  blockerFocus?: "people" | "equipment" | "method" | "system" | "documentation" | "unknown";
  ownershipIntent: boolean;
  genericFallbackTriggered: boolean;
};

export type SalesSignalAnalysis = {
  signals: SalesSignals;
  intents: SalesIntent[];
  evidence: Partial<Record<SalesIntent, string[]>>;
  confidenceHint: "none" | "single" | "combined";
};

export type Customer = {
  id: string;
  name: string;
  contact: string;
  enterprise: string;
  stage: CustomerStage;
  coreNeed: string;
  obstacle: string;
  stakeholderRead: string;
  lastCommunication: string;
  risk: string;
  opportunity: string;
  nextAction: string;
  nextFollowUpAt: string;
};

export type ArsenalItem = {
  id: string;
  title: string;
  category: string;
  description: string;
  script: string;
  stage: CustomerStage;
};

export type BusinessPackSummary = { id: string; name: string; enabled: boolean };

export type AdvisorAnalysis = {
  detectedIntents?: SalesIntent[];
  semanticSignals?: SalesSignals;
  signalEvidence?: SalesSignalAnalysis["evidence"];
  signalConfidenceHint?: SalesSignalAnalysis["confidenceHint"];
  summary: string;
  customerState: string;
  realNeed: string;
  relationshipRead: string;
  cooperationStage: string;
  possibility: string;
  risks: string[];
  strategy: string;
  recommendedReply: string;
  replies: Record<ReplyMode, string>;
  recommendedAction: string;
  recommendedArsenalIds: string[];
};

export type BattleRecord = {
  id: string;
  customerId: string;
  operator: string;
  originalCommunication: string;
  analysis: AdvisorAnalysis;
  finalReply: string;
  arsenalIds: string[];
  actionTaken: string;
  nextAction: string;
  followUpAt: string;
  createdAt: string;
};

export type BattleState = {
  enterprise: { id: string; name: string };
  businessPacks: BusinessPackSummary[];
  currentBusinessPack: BusinessPackSummary;
  customers: Customer[];
  arsenal: ArsenalItem[];
  records: BattleRecord[];
};
