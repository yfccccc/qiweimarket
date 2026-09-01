BEGIN READ ONLY;
SELECT count(*)
FROM pg_catalog.pg_tables
WHERE schemaname = current_schema();
ROLLBACK;
