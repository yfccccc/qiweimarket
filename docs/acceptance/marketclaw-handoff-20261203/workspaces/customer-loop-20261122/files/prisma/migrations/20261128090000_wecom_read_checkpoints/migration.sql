CREATE TABLE "WecomReadCheckpoint" (
 "id" TEXT NOT NULL PRIMARY KEY, "enterpriseId" TEXT NOT NULL, "corpId" TEXT NOT NULL,
 "conversationScope" TEXT NOT NULL DEFAULT '', "notificationId" TEXT,
 "status" TEXT NOT NULL DEFAULT 'pending', "revision" TEXT NOT NULL DEFAULT '', "payloadJson" TEXT NOT NULL DEFAULT '{}',
 "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "leaseUntil" TIMESTAMP(3), "leaseToken" TEXT,
 "attempts" INTEGER NOT NULL DEFAULT 0, "errorCode" TEXT, "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "WecomReadCheckpoint_enterpriseId_fkey" FOREIGN KEY ("enterpriseId") REFERENCES "Enterprise"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "WecomReadCheckpoint_notificationId_fkey" FOREIGN KEY ("notificationId") REFERENCES "WecomDataZoneNotification"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "WecomReadCheckpoint_notificationId_conversationScope_status_idx" ON "WecomReadCheckpoint"("notificationId","conversationScope","status");
