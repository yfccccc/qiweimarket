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

type CallbackRoute = "command" | "events";

function logVerification(route: CallbackRoute, status: string, httpStatus: number, elapsedMs: number, success: boolean) {
  const correlationId = randomUUID();
  const safeRoute = route === "command" || route === "events" ? route : "unclassified";
  const phase = status === "URL_VERIFIED" ? "complete"
    : status === "INVALID_SIGNATURE" ? "signature"
      : status === "INVALID_CIPHERTEXT" ? "decryption"
        : status === "INVALID_RECEIVER" ? "receiver"
          : status === "VERIFICATION_NOT_CONFIGURED" ? "configuration"
            : status === "MISSING_PARAMETERS" || status === "INVALID_PARAMETERS" ? "parameters" : "unclassified";
  const record = {
    timestamp: new Date().toISOString(),
    correlationId,
    route: safeRoute,
    path: safeRoute === "unclassified" ? "unclassified" : `/api/wecom/${safeRoute}`,
    method: "GET",
    phase,
    status,
    httpStatus,
    elapsedMs: Number.isFinite(elapsedMs) ? Math.max(0, Math.round(elapsedMs)) : null
  };
  if (success) console.info("wecom_callback_verification_success", record);
  else console.warn("wecom_callback_verification_failure", record);
  return correlationId;
}

export function logWecomCallbackVerificationFailure(input: {
  route?: CallbackRoute;
  status: string;
  httpStatus: number;
  elapsedMs: number;
}) {
  // Keep this record deliberately separate from the request and callback payload.
  // Neither raw parameters nor decrypted values are safe diagnostic context.
  return logVerification(input.route ?? "command",
    SAFE_CALLBACK_STATUSES.has(input.status) ? input.status : "UNCLASSIFIED",
    SAFE_HTTP_STATUSES.has(input.httpStatus) ? input.httpStatus : 500,
    input.elapsedMs, false);
}

export function logWecomCallbackVerificationSuccess(route: CallbackRoute, elapsedMs: number) {
  return logVerification(route, "URL_VERIFIED", 200, elapsedMs, true);
}
