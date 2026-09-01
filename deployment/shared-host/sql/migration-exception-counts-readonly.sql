BEGIN READ ONLY;
SELECT
  count(*) FILTER (WHERE finished_at IS NULL AND rolled_back_at IS NULL AND COALESCE(length(trim(logs)), 0) > 0),
  count(*) FILTER (WHERE finished_at IS NULL AND rolled_back_at IS NULL AND COALESCE(length(trim(logs)), 0) = 0),
  count(*) FILTER (WHERE rolled_back_at IS NOT NULL)
FROM "_prisma_migrations";
ROLLBACK;
