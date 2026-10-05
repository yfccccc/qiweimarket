import { constants, createHash, privateDecrypt } from "node:crypto";
import { getCorpAccessToken, WecomProviderError } from "@/lib/wecom/provider-client";

type Fetcher = typeof fetch;

export const DATAZONE_ABILITIES = {
  prepare: "marketclaw_current_conversation_prepare_v1",
  start: "marketclaw_smart_reply_start_v1",
  result: "marketclaw_smart_reply_result_v1"
} as const;

export type PreparedMessage = {
  msgid: string;
  send_time: number;
  msgtype: number;
  sender_type: 2;
  encrypted_secret_key: string;
  public_key_ver: number;
};

export type DataZoneAnalysis = {
  intent_label: string;
  judgment: string;
  recommended_reply: string;
  next_action: string;
  risk: string;
};

export class DataZoneError extends Error {
  constructor(public readonly code: string) {
    super(code);
    this.name = "DataZoneError";
  }
}

function requiredEnvironment(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new DataZoneError("DATAZONE_NOT_CONFIGURED");
  return value;
}

function safeReply(value: unknown) {
  if (!value || typeof value !== "object") throw new DataZoneError("DATAZONE_INVALID_RESPONSE");
  const reply = value as Record<string, unknown>;
  if (typeof reply.errcode === "number" && reply.errcode !== 0) {
    if (reply.errcode === 48002) throw new DataZoneError("BLOCKED_DATAZONE_PERMISSION");
    throw new DataZoneError(`DATAZONE_${reply.errcode}`);
  }
  if (typeof reply.response_data !== "string") throw new DataZoneError("DATAZONE_INVALID_RESPONSE");
  let parsed: unknown;
  try { parsed = JSON.parse(reply.response_data); }
  catch { throw new DataZoneError("DATAZONE_INVALID_RESPONSE"); }
  const output = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>).output : null;
  if (!output || typeof output !== "object") throw new DataZoneError("DATAZONE_INVALID_RESPONSE");
  return output as Record<string, unknown>;
}

export async function callDataZoneProgram(
  corpId: string,
  abilityId: string,
  input: Record<string, unknown>,
  notifyId = "",
  fetcher: Fetcher = fetch
) {
  const token = await getCorpAccessToken(corpId, fetcher);
  const response = await fetcher(`https://qyapi.weixin.qq.com/cgi-bin/chatdata/sync_call_program?access_token=${encodeURIComponent(token)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      program_id: requiredEnvironment("WECOM_DATAZONE_PROGRAM_ID"),
      ability_id: abilityId,
      notify_id: notifyId || undefined,
      request_data: JSON.stringify({ input })
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000)
  });
  if (!response.ok) throw new DataZoneError(`DATAZONE_HTTP_${response.status}`);
  const payload = await response.json().catch(() => null);
  return safeReply(payload);
}

function privateKeys() {
  const configured = process.env.WECOM_DATAZONE_PRIVATE_KEYS_JSON;
  if (configured) {
    try {
      const parsed = JSON.parse(configured) as Record<string, unknown>;
      return new Map(Object.entries(parsed).filter((item): item is [string, string] => typeof item[1] === "string"));
    } catch { throw new DataZoneError("DATAZONE_PRIVATE_KEY_INVALID"); }
  }
  const single = process.env.WECOM_DATAZONE_PRIVATE_KEY?.replace(/\\n/g, "\n").trim();
  const version = process.env.WECOM_DATAZONE_PUBLIC_KEY_VERSION?.trim();
  return single && version ? new Map([[version, single]]) : new Map<string, string>();
}

export function decryptDataZoneSecretKey(message: PreparedMessage) {
  const key = privateKeys().get(String(message.public_key_ver));
  if (!key) throw new DataZoneError("DATAZONE_PRIVATE_KEY_MISSING");
  try {
    return privateDecrypt({ key: key.replace(/\\n/g, "\n"), padding: constants.RSA_PKCS1_PADDING }, Buffer.from(message.encrypted_secret_key, "base64")).toString("utf8");
  } catch { throw new DataZoneError("DATAZONE_SECRET_KEY_DECRYPT_FAILED"); }
}

export function parsePreparedMessages(value: Record<string, unknown>) {
  if (value.status === "NO_CURRENT_CONVERSATION_MESSAGES") return [];
  if (value.status !== "KEYS_REQUIRED" || !Array.isArray(value.messages)) throw new DataZoneError("DATAZONE_PREPARE_FAILED");
  const messages = value.messages.filter((item): item is PreparedMessage => {
    if (!item || typeof item !== "object") return false;
    const message = item as Record<string, unknown>;
    return typeof message.msgid === "string" && Boolean(message.msgid)
      && typeof message.encrypted_secret_key === "string" && Boolean(message.encrypted_secret_key)
      && typeof message.send_time === "number" && message.sender_type === 2
      && typeof message.msgtype === "number" && typeof message.public_key_ver === "number";
  });
  if (messages.length !== value.messages.length) throw new DataZoneError("DATAZONE_PREPARE_FAILED");
  return messages.sort((left, right) => left.send_time - right.send_time || left.msgid.localeCompare(right.msgid)).slice(-30);
}

export function parseAnalysis(value: Record<string, unknown>): { status: "pending" } | { status: "ready"; analysis: DataZoneAnalysis } {
  if (value.status === "ANALYSIS_PENDING") return { status: "pending" };
  if (value.status !== "ANALYSIS_READY" || !value.analysis || typeof value.analysis !== "object") throw new DataZoneError("DATAZONE_RESULT_FAILED");
  const analysis = value.analysis as Record<string, unknown>;
  const limits: Record<keyof DataZoneAnalysis, number> = { intent_label: 40, judgment: 160, recommended_reply: 150, next_action: 160, risk: 160 };
  const safe = {} as DataZoneAnalysis;
  for (const key of Object.keys(limits) as Array<keyof DataZoneAnalysis>) {
    const item = analysis[key];
    if (typeof item !== "string" || !item.trim() || item.length > limits[key]) throw new DataZoneError("DATAZONE_RESULT_FAILED");
    if (key === "recommended_reply" && item.trim().length < 30) throw new DataZoneError("DATAZONE_RESULT_FAILED");
    safe[key] = item.trim();
  }
  return { status: "ready", analysis: safe };
}

export function safeDataZoneError(error: unknown) {
  if (error instanceof DataZoneError) return error.code;
  if (error instanceof WecomProviderError && error.code === "WECOM_48002") return "BLOCKED_DATAZONE_PERMISSION";
  return "DATAZONE_UNAVAILABLE";
}

export function opaqueHash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}
