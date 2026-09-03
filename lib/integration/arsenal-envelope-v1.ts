import { createHash } from "node:crypto";

export const ARSENAL_CONTRACT_VERSION = "1.0-marketclaw" as const;
export const ARSENAL_USAGE = "MARKETCLAW_INTERNAL_SALES";
export const ARSENAL_PATH = "/api/integrations/content-supply/v1/assets";
export const MAX_PACKAGE_BYTES = 131072;
export type ArsenalEnvelope = {
  contractVersion: typeof ARSENAL_CONTRACT_VERSION;
  eventType: "ASSET_APPROVED" | "ASSET_UPDATED" | "ASSET_WITHDRAWN" | "ASSET_EXPIRED";
  deliveryId: string; idempotencyKey: string; sourceSystem: "CONTENT_SUPPLY_PLATFORM";
  sourceTenantId: string; assetId: string; assetVersion: number;
  assetType: "SALES_MATERIAL_CARD" | "OBJECTION_DRILL" | "REPLY_BASIS" | "USAGE_SCENARIO";
  title: string; summary: string; body: string; factBoundary: string;
  factReferences: Array<{ factId: string; statement: string }>;
  evidenceReferences: Array<{ evidenceId: string; materialId: string; locator: string; contentHash: string }>;
  approvalStatus: "APPROVED"; approvedAt: string;
  allowedUsage: string[]; allowedConsumers: ["MARKETCLAW"];
  validFrom: string; expiresAt: string; withdrawnAt: string | null; checksum: string; createdAt: string;
};
export class IntakeError extends Error {
  constructor(public code: string, public status = 422) { super(code); }
}
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  if (value && typeof value === "object") return "{" + Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => JSON.stringify(key) + ":" + canonicalJson(item)).join(",") + "}";
  return JSON.stringify(value);
}
export function checksumOf(value: Omit<ArsenalEnvelope, "checksum">) {
  return createHash("sha256").update(canonicalJson(value)).digest("hex");
}
export function sealArsenalEnvelope(value: Omit<ArsenalEnvelope, "checksum">): ArsenalEnvelope {
  return { ...value, checksum: checksumOf(value) };
}
const fields = ["contractVersion","eventType","deliveryId","idempotencyKey","sourceSystem","sourceTenantId","assetId","assetVersion","assetType","title","summary","body","factBoundary","factReferences","evidenceReferences","approvalStatus","approvedAt","allowedUsage","allowedConsumers","validFrom","expiresAt","withdrawnAt","checksum","createdAt"];
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new IntakeError("INVALID_OBJECT");
  return value as Record<string, unknown>;
}
function exact(value: Record<string, unknown>, keys: string[]) {
  if (Object.keys(value).length !== keys.length || keys.some(key => !(key in value))) throw new IntakeError("INCOMPATIBLE_FIELDS");
}
function text(value: unknown, max: number) {
  if (typeof value !== "string" || !value.trim() || value.length > max || /[\u0000-\u0008]/.test(value)) throw new IntakeError("INVALID_TEXT");
}
function date(value: unknown): number {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT/.test(value) || !Number.isFinite(Date.parse(value))) throw new IntakeError("INVALID_DATE");
  return Date.parse(value);
}
export function validateArsenalEnvelope(value: unknown, now = Date.now()): ArsenalEnvelope {
  const p = object(value); exact(p, fields);
  if (p.contractVersion !== ARSENAL_CONTRACT_VERSION) throw new IntakeError("UNKNOWN_CONTRACT_VERSION");
  if (p.sourceSystem !== "CONTENT_SUPPLY_PLATFORM" || p.approvalStatus !== "APPROVED") throw new IntakeError("APPROVAL_REQUIRED", 403);
  for (const key of ["deliveryId","idempotencyKey","sourceTenantId","assetId"]) { text(p[key], 180); if (!/^[a-zA-Z0-9:_-]+$/.test(p[key] as string)) throw new IntakeError("INVALID_IDENTIFIER"); }
  text(p.title, 300); text(p.summary, 2000); text(p.body, 24000); text(p.factBoundary, 2000);
  if (!Number.isSafeInteger(p.assetVersion) || (p.assetVersion as number) < 1) throw new IntakeError("INVALID_VERSION");
  if (!["SALES_MATERIAL_CARD","OBJECTION_DRILL","REPLY_BASIS","USAGE_SCENARIO"].includes(String(p.assetType))) throw new IntakeError("INVALID_ASSET_TYPE");
  if (!["ASSET_APPROVED","ASSET_UPDATED","ASSET_WITHDRAWN","ASSET_EXPIRED"].includes(String(p.eventType))) throw new IntakeError("INVALID_EVENT");
  if (!Array.isArray(p.allowedConsumers) || p.allowedConsumers.length !== 1 || p.allowedConsumers[0] !== "MARKETCLAW"
    || !Array.isArray(p.allowedUsage) || p.allowedUsage.length !== 1 || p.allowedUsage[0] !== ARSENAL_USAGE) throw new IntakeError("USAGE_DENIED", 403);
  if (!Array.isArray(p.factReferences) || p.factReferences.length < 1 || p.factReferences.length > 50
    || !Array.isArray(p.evidenceReferences) || p.evidenceReferences.length !== p.factReferences.length) throw new IntakeError("EVIDENCE_REQUIRED");
  const factIds = new Set<string>();
  for (const entry of p.factReferences) {
    const f = object(entry); exact(f, ["factId","statement"]); text(f.factId,180); text(f.statement,2000);
    if (factIds.has(f.factId as string)) throw new IntakeError("DUPLICATE_FACT");
    factIds.add(f.factId as string);
  }
  const evidenceIds = new Set<string>();
  for (const entry of p.evidenceReferences) {
    const e = object(entry); exact(e,["evidenceId","materialId","locator","contentHash"]);
    text(e.materialId,180); text(e.locator,500);
    if (!factIds.has(e.evidenceId as string) || evidenceIds.has(e.evidenceId as string) || !/^[a-f0-9]{64}$/.test(String(e.contentHash))) throw new IntakeError("INVALID_EVIDENCE");
    evidenceIds.add(e.evidenceId as string);
  }
  const from = date(p.validFrom), until = date(p.expiresAt);
  if (date(p.approvedAt) > now + 60000 || date(p.createdAt) > now + 60000 || until <= from) throw new IntakeError("INVALID_VALIDITY");
  const active = p.eventType === "ASSET_APPROVED" || p.eventType === "ASSET_UPDATED";
  if (active && (from > now || until <= now || p.withdrawnAt !== null)) throw new IntakeError("ASSET_NOT_ACTIVE",403);
  if (p.eventType === "ASSET_WITHDRAWN") { if (date(p.withdrawnAt) > now + 60000) throw new IntakeError("INVALID_WITHDRAWAL"); }
  else if (p.withdrawnAt !== null) throw new IntakeError("INVALID_WITHDRAWAL");
  // The upstream may invalidate an asset early when a cited fact expires.
  // A signed terminal event only removes rights; it never extends expiresAt.
  const { checksum, ...unsigned } = p;
  if (typeof checksum !== "string" || !/^[a-f0-9]{64}$/.test(checksum) || checksumOf(unsigned as Omit<ArsenalEnvelope,"checksum">) !== checksum) throw new IntakeError("CHECKSUM_MISMATCH");
  return p as ArsenalEnvelope;
}
// Immutable content identity deliberately excludes delivery/event lifecycle metadata.
export function assetIdentity(p: ArsenalEnvelope) {
  return createHash("sha256").update(canonicalJson({
    sourceTenantId:p.sourceTenantId,assetId:p.assetId,assetVersion:p.assetVersion,assetType:p.assetType,
    title:p.title,summary:p.summary,body:p.body,factBoundary:p.factBoundary,factReferences:p.factReferences,
    evidenceReferences:p.evidenceReferences,approvalStatus:p.approvalStatus,approvedAt:p.approvedAt,
    allowedUsage:p.allowedUsage,allowedConsumers:p.allowedConsumers,validFrom:p.validFrom,expiresAt:p.expiresAt
  })).digest("hex");
}
