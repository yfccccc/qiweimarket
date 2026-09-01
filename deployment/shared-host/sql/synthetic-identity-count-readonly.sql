BEGIN READ ONLY;
SELECT (
  (SELECT count(*) FROM "User" WHERE email LIKE 'rc13-%@example.invalid') +
  (SELECT count(*) FROM "Enterprise" WHERE id LIKE 'rc13-%') +
  (SELECT count(*) FROM "Customer" WHERE id LIKE 'rc13-%') +
  (SELECT count(*) FROM "BusinessPack" WHERE id LIKE 'rc13-%')
);
ROLLBACK;
