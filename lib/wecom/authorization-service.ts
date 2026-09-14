import { createHash, randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { configuredSuiteId } from "@/lib/wecom/configuration";
import { decryptWecomCredential, encryptWecomCredential } from "@/lib/wecom/secret-store";
import { clearWecomProviderCaches, exchangePermanentCode, getAuthInfo } from "@/lib/wecom/provider-client";

export type WecomInstructionResult = "suite_ticket" | "create_auth" | "change_auth" | "cancel_auth" | "ignored";

function xmlValue(xml: string, tag: string) {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = xml.match(new RegExp(`<${escaped}>\\s*(?:<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>|([^<]*))\\s*</${escaped}>`, "i"));
  return (match?.[1] || match?.[2] || "").trim();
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

async function persistAuthorization(authCode: string, authCodeHash: string) {
  const suiteId = configuredSuiteId();
  if (!suiteId) throw new Error("WECOM_SUITE_NOT_CONFIGURED");
  const details = await exchangePermanentCode(authCode);
  const now = new Date();
  return prisma.$transaction(async tx => {
    const existing = await tx.wecomAuthorization.findUnique({ where: { suiteId_corpId: { suiteId, corpId: details.corpId } } });
    if (existing) {
      return tx.wecomAuthorization.update({
        where: { suiteId_corpId: { suiteId, corpId: details.corpId } },
        data: {
          permanentCodeCiphertext: encryptWecomCredential(details.permanentCode),
          lastAuthCodeHash: authCodeHash,
          agentId: details.agentId,
          authorizationStatus: "active",
          authorizedAt: now,
          cancelledAt: null
        }
      });
    }
    const enterprise = await tx.enterprise.create({ data: { name: details.corpName } });
    await tx.businessPack.create({
      data: { id: `bp-wecom-${randomUUID()}`, enterpriseId: enterprise.id, name: "默认业务包", enabled: true }
    });
    const authorization = await tx.wecomAuthorization.create({
      data: {
        suiteId,
        corpId: details.corpId,
        enterpriseId: enterprise.id,
        permanentCodeCiphertext: encryptWecomCredential(details.permanentCode),
        lastAuthCodeHash: authCodeHash,
        agentId: details.agentId,
        authorizationStatus: "active",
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
}

const pendingInstalls = new Map<string, ReturnType<typeof persistAuthorization>>();

export async function installAuthorization(authCode: string) {
  if (!authCode) throw new Error("WECOM_AUTH_CODE_MISSING");
  const authCodeHash = createHash("sha256").update(authCode).digest("hex");
  const completed = await prisma.wecomAuthorization.findFirst({ where: { lastAuthCodeHash: authCodeHash } });
  if (completed) return completed;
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
  const infoType = xmlValue(message, "InfoType").toLowerCase();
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
