import { randomUUID } from "node:crypto";

const SAFE_CALLBACK_STATUSES = new Set([
  "MISSING_PARAMETERS",
  "INVALID_PARAMETERS",
  "VERIFICATION_NOT_CONFIGURED",
  "INVALID_SIGNATURE",
  "INVALID_CIPHERTEXT",
  "INVALID_MESSAGE",
  "INVALID_RECEIVER",
  "INVALID_CONTENT_TYPE",
  "METHOD_NOT_ALLOWED",
  "PAYLOAD_TOO_LARGE"
]);

const SAFE_HTTP_STATUSES = new Set([400, 403, 405, 413, 415, 503]);

export function logWecomCallbackVerificationFailure(input: {
  status: string;
  httpStatus: number;
  elapsedMs: number;
}) {
  const correlationId = randomUUID();
  // Keep this record deliberately separate from the request and callback payload.
  // Neither raw parameters nor decrypted values are safe diagnostic context.
  console.warn("wecom_callback_verification_failure", {
    correlationId,
    route: "command",
    method: "GET",
    status: SAFE_CALLBACK_STATUSES.has(input.status) ? input.status : "UNCLASSIFIED",
    httpStatus: SAFE_HTTP_STATUSES.has(input.httpStatus) ? input.httpStatus : 500,
    elapsedMs: Number.isFinite(input.elapsedMs) ? Math.max(0, Math.round(input.elapsedMs)) : null
  });
  return correlationId;
}
