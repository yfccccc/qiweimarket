-- Additive receipts; the existing authorization attempt journal owns encrypted credentials.
CREATE TABLE "WecomAuthorizationNotification" (
    "eventKey" TEXT NOT NULL,
    "suiteId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "providerEventAt" TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "authCodeHash" TEXT,
    "corpId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "completedAt" TIMESTAMP(3),
    "lastErrorCode" TEXT,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "WecomAuthorizationNotification_pkey" PRIMARY KEY ("eventKey")
);

CREATE UNIQUE INDEX "WecomAuthorizationNotification_authCodeHash_key"
    ON "WecomAuthorizationNotification"("authCodeHash");
CREATE INDEX "WecomAuthorizationNotification_status_nextAttemptAt_idx"
    ON "WecomAuthorizationNotification"("status", "nextAttemptAt");
CREATE INDEX "WecomAuthNotification_suite_corp_type_time_idx"
    ON "WecomAuthorizationNotification"("suiteId", "corpId", "eventType", "providerEventAt");
