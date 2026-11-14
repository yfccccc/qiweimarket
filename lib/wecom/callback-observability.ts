import { randomUUID } from "node:crypto";
import type { WecomReceiverDiagnostic } from "./callback-service-adapter";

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

function safeReceiverDiagnostic(value?: WecomReceiverDiagnostic) {
  if (!value) return {};
  const hash = /^[a-f0-9]{64}$/;
  if (typeof value.actualReceiverSha256 !== "string" || !hash.test(value.actualReceiverSha256)
    || typeof value.expectedSuiteSha256 !== "string" || !hash.test(value.expectedSuiteSha256)
    || (value.providerCorpSha256 !== null && (typeof value.providerCorpSha256 !== "string" || !hash.test(value.providerCorpSha256)))
    || value.receiverMatchSuite !== false || typeof value.receiverMatchCorp !== "boolean") return {};
  // Project an explicit scalar allowlist; never spread caller context into a log.
  return {
    actualReceiverSha256: value.actualReceiverSha256,
    expectedSuiteSha256: value.expectedSuiteSha256,
    providerCorpSha256: value.providerCorpSha256,
    receiverMatchSuite: value.receiverMatchSuite,
    receiverMatchCorp: value.receiverMatchCorp
  };
}

function logVerification(route: CallbackRoute, status: string, httpStatus: number, elapsedMs: number, success: boolean, receiverDiagnostic?: WecomReceiverDiagnostic) {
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
    elapsedMs: Number.isFinite(elapsedMs) ? Math.max(0, Math.round(elapsedMs)) : null,
    ...(route === "command" && status === "INVALID_RECEIVER" && httpStatus === 403 && !success
      ? safeReceiverDiagnostic(receiverDiagnostic) : {})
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
  receiverDiagnostic?: WecomReceiverDiagnostic;
}) {
  // Keep this record deliberately separate from the request and callback payload.
  // Neither raw parameters nor decrypted values are safe diagnostic context.
  return logVerification(input.route ?? "command",
    SAFE_CALLBACK_STATUSES.has(input.status) ? input.status : "UNCLASSIFIED",
    SAFE_HTTP_STATUSES.has(input.httpStatus) ? input.httpStatus : 500,
    input.elapsedMs, false, input.receiverDiagnostic);
}

export function logWecomCallbackVerificationSuccess(route: CallbackRoute, elapsedMs: number) {
  return logVerification(route, "URL_VERIFIED", 200, elapsedMs, true);
}
