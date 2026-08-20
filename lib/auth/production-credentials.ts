const PASSWORD_HASH_PATTERN = /^pbkdf2-sha256\$(\d{6,7})\$([A-Za-z0-9_-]{22,})\$([A-Za-z0-9_-]{43})$/;
const MINIMUM_ITERATIONS = 210_000;
const MAXIMUM_ITERATIONS = 2_000_000;

function decodeBase64Url(value: string) {
  try {
    const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="));
    return Uint8Array.from(binary, character => character.charCodeAt(0));
  } catch {
    return null;
  }
}

function configuredEmail() {
  return process.env.MARKETCLAW_LOGIN_EMAIL?.trim().toLowerCase() ?? "";
}

function configuredHash() {
  return process.env.MARKETCLAW_LOGIN_PASSWORD_HASH?.trim() ?? "";
}

function constantTimeEqual(left: Uint8Array, right: Uint8Array) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left[index] ^ right[index];
  return difference === 0;
}

export function productionCredentialConfigurationStatus() {
  const email = configuredEmail();
  const match = configuredHash().match(PASSWORD_HASH_PATTERN);
  const iterations = match ? Number(match[1]) : 0;
  return {
    emailConfigured: Boolean(email && email.includes("@") && email.length <= 320),
    passwordHashConfigured: Boolean(match && iterations >= MINIMUM_ITERATIONS && iterations <= MAXIMUM_ITERATIONS),
    secretValueEmitted: false as const
  };
}

export async function verifyProductionCredentials(emailInput: string, password: string) {
  if (!emailInput || emailInput.length > 320 || !password || password.length > 512) return null;
  const status = productionCredentialConfigurationStatus();
  if (!status.emailConfigured || !status.passwordHashConfigured) return null;
  const normalizedEmail = emailInput.trim().toLowerCase();
  if (normalizedEmail !== configuredEmail()) return null;
  const match = configuredHash().match(PASSWORD_HASH_PATTERN);
  if (!match) return null;
  const iterations = Number(match[1]);
  const salt = decodeBase64Url(match[2]);
  const expected = decodeBase64Url(match[3]);
  if (!salt || salt.length < 16 || !expected || expected.length !== 32) return null;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const derived = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256));
  return constantTimeEqual(derived, expected) ? normalizedEmail : null;
}
