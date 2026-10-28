import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { configuredSuiteId } from "@/lib/wecom/configuration";
import { logWecomAuthorizationFailure, resumeWecomAuthorizationNotification } from "@/lib/wecom/authorization-service";

export { acceptWecomAuthorizationNotification } from "@/lib/wecom/authorization-service";

type ProcessingSummary = { scanned: number; completed: number; deferred: number; failed: number };
type NotificationRuntime = typeof globalThis & { marketclawWecomNotificationRun?: Promise<ProcessingSummary> };

/** A bounded recovery pass for this one authorization protocol, not a generic job runner. */
export async function processWecomAuthorizationNotifications(options: { limit?: number; now?: Date } = {}): Promise<ProcessingSummary> {
  const runtime = globalThis as NotificationRuntime;
  if (runtime.marketclawWecomNotificationRun) return runtime.marketclawWecomNotificationRun;
  const run = async (): Promise<ProcessingSummary> => {
    const summary = { scanned: 0, completed: 0, deferred: 0, failed: 0 };
    const suiteId = configuredSuiteId();
    if (!suiteId) return summary;
    const requestedLimit = options.limit ?? 5;
    const limit = Number.isSafeInteger(requestedLimit) ? Math.max(1, Math.min(requestedLimit, 20)) : 5;
    const notifications = await prisma.wecomAuthorizationNotification.findMany({
      where: { suiteId, eventType: "create_auth", status: "pending", nextAttemptAt: { lte: options.now ?? new Date() } },
      orderBy: [{ receivedAt: "asc" }, { eventKey: "asc" }],
      take: limit,
      select: { eventKey: true }
    });
    for (const notification of notifications) {
      summary.scanned += 1;
      try {
        const result = await resumeWecomAuthorizationNotification(notification.eventKey);
        if (result === "completed") summary.completed += 1;
        else if (result === "deferred") summary.deferred += 1;
        else summary.failed += 1;
      } catch (error) {
        // A database outage leaves the durable row pending for the next recovery pass.
        summary.failed += 1;
        logWecomAuthorizationFailure({ correlationId: randomUUID(), route: "notification", operation: "process_notification", instructionType: "create_auth", error });
      }
    }
    return summary;
  };
  const operation = run();
  runtime.marketclawWecomNotificationRun = operation;
  try {
    return await operation;
  } finally {
    if (runtime.marketclawWecomNotificationRun === operation) delete runtime.marketclawWecomNotificationRun;
  }
}
