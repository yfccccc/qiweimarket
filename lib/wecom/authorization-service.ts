import { createHash, randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { configuredSuiteId } from "@/lib/wecom/configuration";
import { decryptWecomCredential, encryptWecomCredential } from "@/lib/wecom/secret-store";
import { clearWecomProviderCaches, exchangePermanentCode, getAuthInfo, type PermanentCodeExchange } from "@/lib/wecom/provider-client";

export type WecomInstructionResult = "suite_ticket" | "create_auth" | "change_auth" | "cancel_auth" | "ignored";
export type WecomAuthorizationFailurePhase = "exchange" | "stage" | "commit";

class WecomAuthorizationOperationError extends Error {
  readonly code: string;
  readonly phase: WecomAuthorizationFailurePhase;

  constructor(code: string, phase: WecomAuthorizationFailurePhase, cause: unknown) {
    super(code, { cause });
    this.name = "WecomAuthorizationOperationError";
    this.code = code;
    this.phase = phase;
  }
}

function xmlValue(xml: string, tag: string) {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = xml.match(new RegExp(`<${escaped}>\\s*(?:<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>|([^<]*))\\s*</${escaped}>`, "i"));
  return (match?.[1] || match?.[2] || "").trim();
}

export function wecomInstructionType(message: string): WecomInstructionResult {
  const value = xmlValue(message, "InfoType").toLowerCase();
  return value === "suite_ticket" || value === "create_auth" || value === "change_auth" || value === "cancel_auth" ? value : "ignored";
}

function safeErrorCode(error: unknown) {
  const candidate = error && typeof error === "object" && "code" in error ? String(error.code) : error instanceof Error ? error.message : "UNKNOWN";
  return /^(?:WECOM_[A-Z0-9_]+|P\d{4}|HTTP_\d{3}|INVALID_RESPONSE|SUITE_TICKET_MISSING)$/.test(candidate) ? candidate : "UNCLASSIFIED";
}

export function logWecomAuthorizationFailure(input: { correlationId: string; route: string; operation: string; instructionType: string; error: unknown }) {
  const error = input.error;
  const cause = error instanceof Error && "cause" in error ? error.cause : undefined;
  console.error("wecom_authorization_failure", {
    correlationId: input.correlationId,
    route: input.route,
    operation: input.operation,
    instructionType: input.instructionType,
    phase: error instanceof WecomAuthorizationOperationError ? error.phase : "instruction",
    errorName: error instanceof Error ? error.name : "UnknownError",
    errorCode: safeErrorCode(error),
    causeName: cause instanceof Error ? cause.name : undefined,
    causeCode: cause === undefined ? undefined : safeErrorCode(cause)
  });
}

function assertSuite(message: string) {
  const configured = configuredSuiteId();
  const received = xmlValue(message, "SuiteId");
  if (!configured || !received || received !== configured) throw new Error("WECOM_SUITE_MISMATCH");
  return configured;
}

export async function saveSuiteTicket(message: string) {
  const suiteId = assertSuite(message);
  const ticket = xmlValue(message, "SuiteTicket");
  const timestamp = Number(xmlValue(message, "TimeStamp") || xmlValue(message, "CreateTime"));
  if (!ticket || !Number.isSafeInteger(timestamp) || timestamp <= 0) throw new Error("WECOM_SUITE_TICKET_INVALID");
  const ticketUpdatedAt = new Date(timestamp * 1_000);
  const existing = await prisma.wecomSuiteCredential.findUnique({ where: { suiteId } });
  if (existing) {
    if (existing.ticketUpdatedAt > ticketUpdatedAt) return "suite_ticket" as const;
    if (existing.ticketUpdatedAt.getTime() === ticketUpdatedAt.getTime() && decryptWecomCredential(existing.suiteTicketCiphertext) === ticket) return "suite_ticket" as const;
    await prisma.wecomSuiteCredential.update({ where: { suiteId }, data: { suiteTicketCiphertext: encryptWecomCredential(ticket), ticketUpdatedAt } });
  } else {
    await prisma.wecomSuiteCredential.create({ data: { suiteId, suiteTicketCiphertext: encryptWecomCredential(ticket), ticketUpdatedAt } });
  }
  clearWecomProviderCaches();
  return "suite_ticket" as const;
}

function installerEmail(suiteId: string, corpId: string, userId: string) {
  const digest = createHash("sha256").update(`${suiteId}\0${corpId}\0${userId}`).digest("hex").slice(0, 32);
  return `wecom-${digest}@marketclaw.local`;
}

const EXCHANGE_CACHE_TTL_MS = 10 * 60_000;
const exchangeCache = new Map<string, { details: PermanentCodeExchange; expiresAt: number }>();

async function exchangeAuthorization(authCode: string, authCodeHash: string) {
  const cached = exchangeCache.get(authCodeHash);
  if (cached && cached.expiresAt > Date.now()) return cached.details;
  exchangeCache.delete(authCodeHash);
  try {
    const details = await exchangePermanentCode(authCode);
    exchangeCache.set(authCodeHash, { details, expiresAt: Date.now() + EXCHANGE_CACHE_TTL_MS });
    return details;
  } catch (error) {
    throw new WecomAuthorizationOperationError("WECOM_AUTH_CODE_EXCHANGE_FAILED", "exchange", error);
  }
}

async function stageAuthorization(authCode: string, authCodeHash: string) {
  const suiteId = configuredSuiteId();
  if (!suiteId) throw new Error("WECOM_SUITE_NOT_CONFIGURED");
  const details = await exchangeAuthorization(authCode, authCodeHash);
  const now = new Date();
  try {
    return await prisma.$transaction(async tx => {
      const existing = await tx.wecomAuthorization.findUnique({ where: { suiteId_corpId: { suiteId, corpId: details.corpId } } });
      if (existing) {
        return tx.wecomAuthorization.update({
          where: { suiteId_corpId: { suiteId, corpId: details.corpId } },
          data: {
            permanentCodeCiphertext: encryptWecomCredential(details.permanentCode),
            lastAuthCodeHash: authCodeHash,
            agentId: details.agentId,
            authorizationStatus: "provisioning",
            authorizedAt: now,
            cancelledAt: null
          }
        });
      }
      const enterprise = await tx.enterprise.create({ data: { name: details.corpName } });
      const authorization = await tx.wecomAuthorization.create({
        data: {
          suiteId,
          corpId: details.corpId,
          enterpriseId: enterprise.id,
          permanentCodeCiphertext: encryptWecomCredential(details.permanentCode),
          lastAuthCodeHash: authCodeHash,
          agentId: details.agentId,
          authorizationStatus: "provisioning",
          authorizedAt: now
        }
      });
      if (details.authUserId) {
        const user = await tx.user.create({
          data: {
            enterpriseId: enterprise.id,
            name: "企业管理员",
            email: installerEmail(suiteId, details.corpId, details.authUserId),
            role: "admin",
            enabled: true
          }
        });
        await tx.wecomEmployeeBinding.create({
          data: { suiteId, corpId: details.corpId, enterpriseId: enterprise.id, wecomUserId: details.authUserId, userId: user.id }
        });
      }
      return authorization;
    });
  } catch (error) {
    throw new WecomAuthorizationOperationError("WECOM_AUTHORIZATION_STAGE_FAILED", "stage", error);
  }
}

async function completeAuthorization(authCodeHash: string) {
  try {
    return await prisma.$transaction(async tx => {
      const authorization = await tx.wecomAuthorization.findFirst({ where: { lastAuthCodeHash: authCodeHash } });
      if (!authorization) throw new Error("WECOM_AUTHORIZATION_STAGE_MISSING");
      if (authorization.authorizationStatus === "active") return authorization;
      const pack = await tx.businessPack.findFirst({ where: { enterpriseId: authorization.enterpriseId } });
      if (!pack) {
        await tx.businessPack.create({
          data: { id: `bp-wecom-${randomUUID()}`, enterpriseId: authorization.enterpriseId, name: "默认业务包", enabled: true }
        });
      }
      return tx.wecomAuthorization.update({
        where: { suiteId_corpId: { suiteId: authorization.suiteId, corpId: authorization.corpId } },
        data: { authorizationStatus: "active", cancelledAt: null }
      });
    });
  } catch (error) {
    throw new WecomAuthorizationOperationError("WECOM_AUTHORIZATION_COMMIT_FAILED", "commit", error);
  }
}

async function persistAuthorization(authCode: string, authCodeHash: string) {
  const staged = await prisma.wecomAuthorization.findFirst({ where: { lastAuthCodeHash: authCodeHash } });
  if (staged?.authorizationStatus === "active") return staged;
  if (!staged) await stageAuthorization(authCode, authCodeHash);
  const completed = await completeAuthorization(authCodeHash);
  exchangeCache.delete(authCodeHash);
  return completed;
}

const pendingInstalls = new Map<string, ReturnType<typeof persistAuthorization>>();

export async function installAuthorization(authCode: string) {
  if (!authCode) throw new Error("WECOM_AUTH_CODE_MISSING");
  const authCodeHash = createHash("sha256").update(authCode).digest("hex");
  const completed = await prisma.wecomAuthorization.findFirst({ where: { lastAuthCodeHash: authCodeHash } });
  if (completed?.authorizationStatus === "active") return completed;
  const active = pendingInstalls.get(authCodeHash);
  if (active) return active;
  const operation = persistAuthorization(authCode, authCodeHash).finally(() => pendingInstalls.delete(authCodeHash));
  pendingInstalls.set(authCodeHash, operation);
  return operation;
}

export async function refreshAuthorization(message: string) {
  const suiteId = assertSuite(message);
  const corpId = xmlValue(message, "AuthCorpId");
  if (!corpId) throw new Error("WECOM_CORP_MISSING");
  const authorization = await prisma.wecomAuthorization.findUnique({ where: { suiteId_corpId: { suiteId, corpId } } });
  if (!authorization || authorization.authorizationStatus !== "active") throw new Error("WECOM_AUTHORIZATION_NOT_ACTIVE");
  const info = await getAuthInfo(corpId, decryptWecomCredential(authorization.permanentCodeCiphertext));
  await prisma.wecomAuthorization.update({ where: { suiteId_corpId: { suiteId, corpId } }, data: { agentId: info.agentId, authorizationStatus: "active" } });
  return "change_auth" as const;
}

export async function cancelAuthorization(message: string) {
  const suiteId = assertSuite(message);
  const corpId = xmlValue(message, "AuthCorpId");
  if (!corpId) throw new Error("WECOM_CORP_MISSING");
  await prisma.wecomAuthorization.updateMany({
    where: { suiteId, corpId, authorizationStatus: { not: "cancelled" } },
    data: { authorizationStatus: "cancelled", cancelledAt: new Date() }
  });
  clearWecomProviderCaches();
  return "cancel_auth" as const;
}

export async function handleWecomInstruction(message: string): Promise<WecomInstructionResult> {
  const infoType = wecomInstructionType(message);
  if (infoType === "suite_ticket") return saveSuiteTicket(message);
  if (infoType === "create_auth") {
    assertSuite(message);
    const authCode = xmlValue(message, "AuthCode");
    if (!authCode) throw new Error("WECOM_AUTH_CODE_MISSING");
    await installAuthorization(authCode);
    return "create_auth";
  }
  if (infoType === "change_auth") return refreshAuthorization(message);
  if (infoType === "cancel_auth") return cancelAuthorization(message);
  return "ignored";
}
