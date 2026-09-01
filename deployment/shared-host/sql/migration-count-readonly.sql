BEGIN READ ONLY;
SELECT count(*)
FROM "_prisma_migrations"
WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL;
ROLLBACK;
