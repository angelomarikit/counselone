# Migration baseline (SQL Editor / partial apply)

If the database **already has the schema** but `supabase migration list --remote` shows **empty remote** columns, `db push` will try to re-run from `20251127000001` and fail with errors like `type "membership_status" already exists`.

## Fix

1. **Mark applied migrations** (everything already on the DB, usually through the latest except new files):

```powershell
cd C:\CounselOne
$v = Get-ChildItem supabase\migrations\*.sql | ForEach-Object { $_.Name.Split('_')[0] } | Where-Object { $_ -lt 'YYYYMMDDHHMMSS' }
npx supabase migration repair --status applied --remote --yes @v
```

Replace `YYYYMMDDHHMMSS` with the version you still need to **apply** (first migration not yet on the DB).

2. **Apply the remaining migration(s):**

```bash
npx supabase db push --remote --yes
```

Or paste the single `.sql` file in the SQL Editor, then:

```bash
npx supabase migration repair --status applied --remote --yes YYYYMMDDHHMMSS
```

## Verify

```bash
npx supabase migration list --remote
```

Remote column should show timestamps for all local files.

## Prevention

Prefer `supabase db push --remote` (or `migration repair` after intentional SQL Editor hotfixes) so `supabase_migrations.schema_migrations` stays in sync with reality.