# Database tests

`rls.test.sql` verifies row-level security, the invoice guards, `save_invoice`, `dashboard_stats`
and the webhook function `apply_successful_payment` using plain SQL assertions.

## Run on a scratch PostgreSQL (no Supabase needed)

```bash
createdb clientflow_test
psql -d clientflow_test -v ON_ERROR_STOP=1 -f supabase/tests/00_supabase_stubs.sql   # roles/auth/storage stand-ins
for f in supabase/migrations/*.sql; do psql -d clientflow_test -v ON_ERROR_STOP=1 -f "$f"; done
psql -d clientflow_test -v ON_ERROR_STOP=1 -f supabase/tests/rls.test.sql
```

`npm run test:db` does the same using the `PGDATABASE`/`PG*` environment variables (see `scripts/test-db.mjs`).
The script runs inside a transaction and rolls back, so it can be re-run safely.

Never run `00_supabase_stubs.sql` against a real Supabase project.
