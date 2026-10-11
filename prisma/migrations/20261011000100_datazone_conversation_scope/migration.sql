-- Local candidate only. No row updates/backfill. Legacy unscoped results remain
-- retained but are invisible to the new conversation path. Production requires
-- separately approved migration and backup. Old runtime must not be used after
-- scoped records exist (it does not enforce employee isolation).
ALTER TABLE "WecomSmartReplyResult" ADD COLUMN "conversationScope" TEXT;
CREATE UNIQUE INDEX "WecomSmartReplyResult_enterpriseId_customerId_conversationSco_key"
ON "WecomSmartReplyResult"("enterpriseId", "customerId", "conversationScope", "messageId");
DROP INDEX "WecomSmartReplyResult_enterpriseId_customerId_messageId_key";
