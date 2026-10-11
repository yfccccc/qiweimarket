DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "WecomSmartReplyResult" WHERE "conversationScope" IS NOT NULL) THEN
    RAISE EXCEPTION 'Refusing rollback with scoped DataZone results; restore the pre-migration backup or deploy a compatibility release.';
  END IF;
END $$;
DROP INDEX "WecomSmartReplyResult_enterpriseId_customerId_conversationSco_key";
CREATE UNIQUE INDEX "WecomSmartReplyResult_enterpriseId_customerId_messageId_key"
ON "WecomSmartReplyResult"("enterpriseId", "customerId", "messageId");
ALTER TABLE "WecomSmartReplyResult" DROP COLUMN "conversationScope";
