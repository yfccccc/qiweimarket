\set ON_ERROR_STOP on
-- Transport-boundary regression literals (comment only): single ' double " backslash \ dollar $ and spaces.
BEGIN READ ONLY;
SELECT current_setting('max_connections')::integer
     - current_setting('superuser_reserved_connections')::integer
     - count(*)::integer
FROM pg_stat_activity
WHERE backend_type = 'client backend'
  AND pid <> pg_backend_pid();
ROLLBACK;
