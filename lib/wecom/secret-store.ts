import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { WecomConfigurationError } from "@/lib/wecom/configuration";

function encryptionKey() {
  const encoded = process.env.WECOM_CREDENTIAL_ENCRYPTION_KEY?.trim() ?? "";
  const key = Buffer.from(encoded, "base64");
  if (!encoded || key.length !== 32) throw new WecomConfigurationError("WeCom credential encryption is unavailable");
  return key;
}

export function encryptWecomCredential(value: string) {
  if (!value) throw new Error("Credential is empty");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), ciphertext.toString("base64url"), cipher.getAuthTag().toString("base64url")].join(".");
}

export function decryptWecomCredential(value: string) {
  const [version, ivValue, ciphertextValue, tagValue, extra] = value.split(".");
  if (version !== "v1" || !ivValue || !ciphertextValue || !tagValue || extra) throw new Error("Credential ciphertext is invalid");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivValue, "base64url"));
  decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ciphertextValue, "base64url")), decipher.final()]).toString("utf8");
}
