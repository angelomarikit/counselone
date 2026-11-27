# Test platform admin account

## Automated (recommended)

1. In [Supabase Dashboard](https://supabase.com/dashboard) → **Project Settings → API**, copy the **service_role** key into `.env.local` as `SUPABASE_SERVICE_ROLE_KEY` (never commit this file).

2. In PowerShell from the project root:

```powershell
$env:TEST_ADMIN_EMAIL="platform.admin@counselone.test"
$env:TEST_ADMIN_PASSWORD="CounselOne-Test-2026!"
npm run seed:admin
```

3. Sign in at `/login`, then open `/platform` to provision a firm.

## Manual (no service role)

1. Supabase Dashboard → **Authentication → Users → Add user** (email + password, auto-confirm email).

2. SQL Editor:

```sql
insert into public.platform_admins (user_id, notes)
select id, 'Manual test bootstrap'
from auth.users
where lower(email) = lower('YOUR_EMAIL_HERE')
on conflict (user_id) do nothing;
```

3. Sign in and use `/platform`.

## Invitation email mismatch (local testing)

If you provisioned a firm for `partner@firm.com` but you are signed in as `dev@counselone.com`:

1. Apply `supabase/migrations/20251128000004_platform_admin_accept_invitation_override.sql` in the SQL Editor.
2. On the invite link, use **Join workspace (platform admin override)** (visible when you are a platform admin).

Or attach manually:

```sql
-- Replace emails and use your firm id from the firms table
insert into public.firm_memberships (firm_id, user_id, status, joined_at)
select f.id, u.id, 'active', now()
from public.firms f
cross join auth.users u
where f.slug = 'angelo-marikit'
  and lower(u.email) = lower('dev@counselone.com')
on conflict (firm_id, user_id) do update
set status = 'active', joined_at = coalesce(firm_memberships.joined_at, excluded.joined_at);

insert into public.membership_roles (membership_id, role_id)
select m.id, r.id
from public.firm_memberships m
join public.firms f on f.id = m.firm_id
join public.roles r on r.code = 'managing_partner'
join auth.users u on u.id = m.user_id
where f.slug = 'angelo-marikit' and lower(u.email) = lower('dev@counselone.com')
on conflict (membership_id, role_id) do nothing;
```

Then open `/app` and pick the firm workspace.

## Workspace admin (Documents / Phase 3 — your login, one firm)

If upload shows **“new row violates row-level security policy for table documents”**, do **both**:

1. **Migrations** — In SQL Editor, run (in order)  
   `20251129000001_phase3_documents.sql`,  
   `20251129000002_phase3_document_folder_scope.sql`,  
   `20251129000003_phase3_document_access_fix.sql`,  
   **`20251129000004_document_upload_rpc.sql`** (upload path; re-grants document permissions).  
   Plus earlier Phase 1–2 files if not applied yet.

2. **Firm admin role** — Edit and run  
   [`supabase/scripts/grant_workspace_managing_partner.sql`](../supabase/scripts/grant_workspace_managing_partner.sql)  
   (set `v_email` and `v_slug`; for **Angelo Marikit** the slug is usually `angelo-marikit`).

Sign out and sign in again (or hard refresh), open that firm, retry **Upload**.

Platform admin (`platform_admins`) does **not** bypass firm RLS — you still need **active membership + managing_partner** on that workspace.