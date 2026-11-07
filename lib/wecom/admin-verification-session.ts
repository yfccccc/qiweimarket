import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const ADMIN_VERIFICATION_COOKIE = "marketclaw_wecom_admin_verification";
export const ADMIN_VERIFICATION_TTL = 5 * 60_000;
export const ADMIN_PHONE_COOKIE = "marketclaw_wecom_admin_phone";
export type VerificationSponsor = {
  platformAdminId: string; identityId: string; impersonationId: string;
  authVersion: number; impersonationStartedAt: number; sessionExpiresAt: number;
};
export type VerificationTarget = {
  enterpriseId: string; enterpriseName: string; suiteId: string; corpId: string;
  attemptHash: string; authorizationUpdatedAt: string; credentialHash: string;
};
export type AdminVerification = {
  id: string; sessionHash: string; target: VerificationTarget; createdAt: number; expiresAt: number;
  phase: "oauth" | "checking" | "verified" | "recovering" | "completed" | "failed";
  userId?: string; agentId?: string; verifiedAt?: number; confirmedAt?: number; failure?: string;
  phone?: { invitation: string; claimed: boolean; cookieHash?: string; sponsor: VerificationSponsor };
};
// Ephemeral and fail closed: a restart or different process cannot reconstruct a
// verified identity from a cookie. No account, binding or formal intent is written.
const host = globalThis as typeof globalThis & { marketclawAdminVerification?: {
  sessions: Map<string, AdminVerification>; codes: Map<string, number>;
} };
const store = host.marketclawAdminVerification ??= { sessions: new Map(), codes: new Map() };
export const verificationHash = (value: string) => createHash("sha256").update(value).digest("hex");
function signingKey() {
  const key = process.env.MARKETCLAW_SESSION_SECRET || "";
  if (key.length < 32) throw new Error("ADMIN_VERIFICATION_UNAVAILABLE");
  return key;
}
function equal(a: string, b: string) {
  const left = Buffer.from(a); const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
function sweep(now: number) {
  for (const [id, value] of store.sessions) if (value.expiresAt <= now) store.sessions.delete(id);
  for (const [id, expiry] of store.codes) if (expiry <= now) store.codes.delete(id);
}
export function createAdminVerification(target: VerificationTarget, session: string, now = Date.now()) {
  sweep(now);
  if (!session || store.sessions.size >= 256) throw new Error("ADMIN_VERIFICATION_UNAVAILABLE");
  const nonce = randomBytes(16).toString("hex");
  const id = nonce + createHmac("sha256", signingKey()).update(`admin-verification:${nonce}`).digest("hex");
  store.sessions.set(id, { id, target: { ...target }, sessionHash: verificationHash(session),
    createdAt: now, expiresAt: now + ADMIN_VERIFICATION_TTL, phase: "oauth" });
  return id;
}
function readSignedVerification(id: string, now: number) {
  if (!/^[a-f0-9]{96}$/.test(id)) throw new Error("ADMIN_VERIFICATION_INVALID");
  const expected = createHmac("sha256", signingKey()).update(`admin-verification:${id.slice(0, 32)}`).digest("hex");
  if (!equal(expected, id.slice(32))) throw new Error("ADMIN_VERIFICATION_INVALID");
  const item = store.sessions.get(id);
  if (!item || item.expiresAt <= now || item.createdAt > now) throw new Error("ADMIN_VERIFICATION_EXPIRED_OR_CONTEXT_CHANGED");
  return item;
}
export function readAdminVerification(id: string, session: string, enterpriseId: string, now = Date.now()) {
  const item = readSignedVerification(id, now);
  if (!session || item.target.enterpriseId !== enterpriseId
    || !equal(item.sessionHash, verificationHash(session))) throw new Error("ADMIN_VERIFICATION_EXPIRED_OR_CONTEXT_CHANGED");
  return item;
}
export function claimAdminOAuth(id: string, cookie: string, session: string, enterpriseId: string, code: string, now = Date.now()) {
  if (!equal(id, cookie) || !code || Buffer.byteLength(code) > 512) throw new Error("ADMIN_VERIFICATION_INVALID");
  const item = readAdminVerification(id, session, enterpriseId, now);
  if (item.phone) throw new Error("ADMIN_VERIFICATION_INVALID");
  return claimCode(item, code, now);
}
function claimCode(item: AdminVerification, code: string, now: number) {
  if (!code || Buffer.byteLength(code) > 512) throw new Error("ADMIN_VERIFICATION_INVALID");
  const codeHash = verificationHash(code);
  sweep(now);
  if (item.phase !== "oauth" || store.codes.has(codeHash) || store.codes.size >= 512) throw new Error("ADMIN_VERIFICATION_REPLAY");
  // Synchronous claim precedes every await/provider call, including concurrent callbacks.
  item.phase = "checking";
  store.codes.set(codeHash, now + ADMIN_VERIFICATION_TTL);
  return item;
}
// A phone challenge grants identity verification only. The original platform
// session remains required to read/adopt the proof and explicitly confirm recovery.
export function createAdminPhoneVerification(target: VerificationTarget, session: string, sponsor: VerificationSponsor, now = Date.now()) {
  if (!Number.isSafeInteger(sponsor.sessionExpiresAt) || sponsor.sessionExpiresAt <= now) throw new Error("ADMIN_VERIFICATION_EXPIRED");
  const id = createAdminVerification(target, session, now);
  const item = readAdminVerification(id, session, target.enterpriseId, now);
  const signature = createHmac("sha256", signingKey()).update(`admin-phone:${id}`).digest("hex");
  item.phone = { invitation: `${id}.${signature}`, claimed: false, sponsor: { ...sponsor } };
  item.expiresAt = Math.min(item.expiresAt, sponsor.sessionExpiresAt);
  return item;
}
export function claimAdminPhoneInvitation(invitation: string, now = Date.now()) {
  if (!/^[a-f0-9]{96}\.[a-f0-9]{64}$/.test(invitation)) throw new Error("ADMIN_VERIFICATION_INVALID");
  const item = readSignedVerification(invitation.slice(0, 96), now);
  if (!item.phone || !equal(invitation, item.phone.invitation)) throw new Error("ADMIN_VERIFICATION_INVALID");
  if (item.phone.claimed || item.phase !== "oauth") throw new Error("ADMIN_VERIFICATION_REPLAY");
  const cookie = `${item.id}.${randomBytes(32).toString("hex")}`;
  item.phone.claimed = true; item.phone.cookieHash = verificationHash(cookie);
  return { item, cookie };
}
export function readAdminPhoneVerification(cookie: string, now = Date.now()) {
  if (!/^[a-f0-9]{96}\.[a-f0-9]{64}$/.test(cookie)) throw new Error("ADMIN_VERIFICATION_INVALID");
  const item = readSignedVerification(cookie.slice(0, 96), now);
  if (!item.phone?.claimed || !item.phone.cookieHash || !equal(item.phone.cookieHash, verificationHash(cookie))) throw new Error("ADMIN_VERIFICATION_INVALID");
  return item;
}
export function claimAdminPhoneOAuth(state: string, cookie: string, code: string, now = Date.now()) {
  const item = readAdminPhoneVerification(cookie, now);
  if (!equal(state, item.id)) throw new Error("ADMIN_VERIFICATION_INVALID");
  return claimCode(item, code, now);
}
export function claimAdminRecovery(item: AdminVerification, now = Date.now()) {
  if (item.phase === "completed") return false;
  if (item.phase !== "verified" || !item.userId || !item.agentId || !item.verifiedAt
    || item.expiresAt <= now || item.verifiedAt > now) throw new Error("ADMIN_RECOVERY_CONFIRMATION_INVALID");
  item.phase = "recovering"; item.confirmedAt = now;
  return true;
}
