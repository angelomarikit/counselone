# Supabase migrations

**Production runbook:** [docs/INFRASTRUCTURE_OPS.md](../docs/INFRASTRUCTURE_OPS.md) (Vercel, secrets, Edge cron, smoke tests).

## Apply all pending (recommended)

```bash
supabase link --project-ref <ref>
supabase db push
```

## Apply Phase 1 only (legacy manual path)

1. Create a Supabase project.
2. Run migrations in the SQL Editor **in order**:
   - `20251127000001_phase1_foundation.sql`
   - `20251127000002_phase1_audit_rls_hardening.sql` (required if `001` was applied before 2026-11-27 audit)
   - `20251127000003_fix_accept_invitation_upsert.sql`
   - `20251127000004_phase1_api_grants.sql` (**required** if you see `permission denied for table firm_memberships`)
3. Disable public sign-ups in Authentication settings (invitation-only onboarding).
4. Configure email templates for password recovery as needed.
5. After first user exists, promote a platform admin:
   ```sql
   insert into platform_admins (user_id) values ('YOUR_AUTH_USER_UUID');
   ```

Migrations are **not** automatically executed from this repository; confirm execution before testing database-backed features.