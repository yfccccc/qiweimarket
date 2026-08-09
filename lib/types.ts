export type CustomerStage = "new" | "deep_following" | "risk_or_stalled";
export type ReplyMode = "short" | "standard" | "detailed";
export type Channel = "web" | "wecom";
export type CnasSalesIntent = "investment_concern" | "delay_impact" | "pilot_start";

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
  detectedIntents?: CnasSalesIntent[];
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
