# RC13 database-capacity query quoting root cause

V6 stopped before `snapshot.sh`. The failing operation was a window-orchestration command, not a repository script: local PowerShell constructed an SSH command containing remote Bash, `docker exec sh -c`, and `psql -c`. The SQL fragment `current_setting('max_connections')` crossed every parser as string content. Its quotes were altered before PostgreSQL parsed it, producing a configuration-name error and exit 1.

The V6 evidence proves the stage, failure reason, exit code, and that no later production step ran. It did not contain a repository command ID, source line, or persisted redacted stderr hash, so those facts cannot be retroactively invented.

The replacement uses `sql/database-capacity-readonly.sql` as immutable bytes and redirects it to `docker exec -i`. The only container-side shell string is a fixed `psql` invocation that expands existing container `POSTGRES_USER` and `POSTGRES_DB`; it contains no SQL or caller data. `psql` receives `ON_ERROR_STOP=1`, and the SQL begins a read-only transaction. The wrapper validates a single numeric result, propagates child nonzero status, atomically persists fixed command metadata plus redacted stderr SHA-256, and has no backup, upload, candidate, credential, or cutover caller.
