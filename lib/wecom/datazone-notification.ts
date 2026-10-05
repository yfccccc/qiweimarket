import { prisma } from "@/lib/prisma";
import { configuredSuiteId } from "@/lib/wecom/configuration";
import { opaqueHash } from "@/lib/wecom/datazone-client";
import { encryptWecomCredential } from "@/lib/wecom/secret-store";

function xmlValue(xml: string, names: string[]) {
  for (const name of names) {
    const match = xml.match(new RegExp(`<${name}>\\s*(?:<!\\[CDATA\\[([^\\]]+)\\]\\]>|([^<]+))\\s*</${name}>`, "i"));
    const value = (match?.[1] || match?.[2] || "").trim();
    if (value) return value;
  }
  return "";
}

export async function captureDataZoneNotification(xml: string) {
  const suiteId = configuredSuiteId();
  const corpId = xmlValue(xml, ["AuthCorpId", "CorpId"]);
  const notifyId = xmlValue(xml, ["NotifyId", "NotifyID"]);
  if (!suiteId || !corpId || !notifyId) return false;
  if (corpId.length > 128 || notifyId.length > 2048) return false;
  const authorization = await prisma.wecomAuthorization.findFirst({
    where: { suiteId, corpId, authorizationStatus: "active", cancelledAt: null },
    select: { enterpriseId: true }
  });
  if (!authorization) return false;
  await prisma.wecomDataZoneNotification.createMany({
    data: [{
      enterpriseId: authorization.enterpriseId,
      suiteId,
      corpId,
      notifyIdHash: opaqueHash(`${suiteId}:${corpId}:${notifyId}`),
      notifyIdCiphertext: encryptWecomCredential(notifyId)
    }],
    skipDuplicates: true
  });
  return true;
}
