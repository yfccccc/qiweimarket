import { createDecipheriv, createHash, timingSafeEqual } from "node:crypto";

type WecomVerificationResult =
  | { ok: true; echo: string }
  | { ok: false; status: "MISSING_PARAMETERS" | "INVALID_PARAMETERS" | "VERIFICATION_NOT_CONFIGURED" | "INVALID_SIGNATURE" | "INVALID_ECHO"; httpStatus: 400 | 403 | 503 };

const SIGNATURE_PATTERN = /^[a-f0-9]{40}$/i;
const TIMESTAMP_PATTERN = /^\d{1,20}$/;

function safeEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left, "utf8");
  const rightBuffer = Buffer.from(right, "utf8");
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function decryptEcho(echo: string, encodingAesKey: string) {
  if (encodingAesKey.length !== 43) return null;
  const key = Buffer.from(`${encodingAesKey}=`, "base64");
  if (key.length !== 32) return null;
  try {
    const encrypted = Buffer.from(echo, "base64");
    if (!encrypted.length || encrypted.length % 16 !== 0) return null;
    const decipher = createDecipheriv("aes-256-cbc", key, key.subarray(0, 16));
    decipher.setAutoPadding(false);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    const padding = decrypted[decrypted.length - 1];
    if (!padding || padding > 32 || padding > decrypted.length) return null;
    for (let index = decrypted.length - padding; index < decrypted.length; index += 1) {
      if (decrypted[index] !== padding) return null;
    }
    const content = decrypted.subarray(0, decrypted.length - padding);
    if (content.length < 20) return null;
    const messageLength = content.readUInt32BE(16);
    const messageEnd = 20 + messageLength;
    if (messageEnd > content.length) return null;
    return content.subarray(20, messageEnd).toString("utf8");
  } catch {
    return null;
  }
}

export function verifyWecomCallbackUrl(searchParams: URLSearchParams): WecomVerificationResult {
  const signature = searchParams.get("msg_signature") || "";
  const timestamp = searchParams.get("timestamp") || "";
  const nonce = searchParams.get("nonce") || "";
  const encryptedEcho = searchParams.get("echostr") || "";
  if (!signature || !timestamp || !nonce || !encryptedEcho) {
    return { ok: false, status: "MISSING_PARAMETERS", httpStatus: 400 };
  }
  if (
    !SIGNATURE_PATTERN.test(signature) ||
    !TIMESTAMP_PATTERN.test(timestamp) ||
    nonce.length > 128 ||
    encryptedEcho.length > 4096
  ) {
    return { ok: false, status: "INVALID_PARAMETERS", httpStatus: 400 };
  }
  const token = process.env.WECOM_CALLBACK_TOKEN;
  const encodingAesKey = process.env.WECOM_ENCODING_AES_KEY;
  if (!token || !encodingAesKey) {
    return { ok: false, status: "VERIFICATION_NOT_CONFIGURED", httpStatus: 503 };
  }
  const expectedSignature = createHash("sha1")
    .update([token, timestamp, nonce, encryptedEcho].sort().join(""), "utf8")
    .digest("hex");
  if (!safeEqual(signature.toLowerCase(), expectedSignature)) {
    return { ok: false, status: "INVALID_SIGNATURE", httpStatus: 403 };
  }
  const echo = decryptEcho(encryptedEcho, encodingAesKey);
  if (echo === null) return { ok: false, status: "INVALID_ECHO", httpStatus: 400 };
  return { ok: true, echo };
}

export function prepareWecomEventCallback() {
  return {
    status: "WECOM_EVENTS_CALLBACK_READY",
    tokenValidation: "RESERVED_NOT_CONFIGURED",
    eventMapping: "RESERVED_NOT_CONFIGURED",
    eventProcessing: "DISABLED",
    customerDataSynchronized: false
  } as const;
}

export function prepareWecomCommandCallback() {
  return {
    status: "WECOM_COMMAND_CALLBACK_READY",
    commandHandling: "RESERVED_NOT_CONFIGURED",
    commandExecuted: false,
    customerDataSynchronized: false
  } as const;
}
