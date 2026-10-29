type NotificationRuntime = typeof globalThis & { __marketclawWecomNotificationTimer?: ReturnType<typeof setInterval> };

export async function register() {
  // The supported npm start entrypoint sets this runtime-only flag. next build does not.
  // Keep Node-only imports inside a positive runtime branch so Edge compilation removes them.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (process.env.MARKETCLAW_WECOM_NOTIFICATION_WORKER !== "true" || !process.env.WECOM_SUITE_ID?.trim()) return;

    const runtime = globalThis as NotificationRuntime;
    if (runtime.__marketclawWecomNotificationTimer) return;
    const { processWecomAuthorizationNotifications } = await import("@/lib/wecom/authorization-notifications");
    const { logWecomAuthorizationFailure } = await import("@/lib/wecom/authorization-service");
    const { randomUUID } = await import("node:crypto");
    if (runtime.__marketclawWecomNotificationTimer) return;

    const recover = async () => {
      try {
        await processWecomAuthorizationNotifications({ limit: 5 });
      } catch (error) {
        logWecomAuthorizationFailure({ correlationId: randomUUID(), route: "notification", operation: "recover_notifications", instructionType: "create_auth", error });
      }
    };
    // The persisted receipt and attempt journal survive restarts. The interval is just a wake-up.
    runtime.__marketclawWecomNotificationTimer = setInterval(() => { void recover(); }, 10_000);
    runtime.__marketclawWecomNotificationTimer.unref();
    void recover();
  }
}
