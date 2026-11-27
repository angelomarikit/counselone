-- Make YOUR login the Managing Partner of ONE firm (full workspace admin, including document.*).
-- Run in Supabase SQL Editor after Phase 1 migrations (and Phase 3 migrations 000001–000003 for Documents).
--
-- 1) Set these two values:
--    :email        — the email you use on /login
--    :firm_slug    — from public.firms.slug (e.g. angelo-marikit)

do $$
declare
  v_email text := 'dev@counselone.com';      -- ← your work email
  v_slug text := 'angelo-marikit';         -- ← firm slug (or query: select id, name, slug from firms)
  v_user_id uuid;
  v_firm_id uuid;
  v_membership_id uuid;
  v_role_id uuid;
begin
  select id into v_user_id from auth.users where lower(email) = lower(v_email) limit 1;
  if v_user_id is null then
    raise exception 'No auth.users row for email %', v_email;
  end if;

  select id into v_firm_id from public.firms where slug = v_slug limit 1;
  if v_firm_id is null then
    raise exception 'No firm with slug % (check: select id, name, slug from public.firms)', v_slug;
  end if;

  insert into public.firm_memberships (firm_id, user_id, status, joined_at)
  values (v_firm_id, v_user_id, 'active', now())
  on conflict (firm_id, user_id) do update
  set status = 'active',
      joined_at = coalesce(public.firm_memberships.joined_at, excluded.joined_at)
  returning id into v_membership_id;

  if v_membership_id is null then
    select id into v_membership_id
    from public.firm_memberships
    where firm_id = v_firm_id and user_id = v_user_id;
  end if;

  select id into v_role_id from public.roles where code = 'managing_partner' and is_system limit 1;
  if v_role_id is null then
    raise exception 'Role managing_partner missing — apply 20251127000001_phase1_foundation.sql';
  end if;

  insert into public.membership_roles (membership_id, role_id, assigned_by)
  values (v_membership_id, v_role_id, v_user_id)
  on conflict (membership_id, role_id) do nothing;

  raise notice 'OK: % is Managing Partner for firm %', v_email, v_slug;
end $$;

-- Quick check (should list document.create, document.read, team.manage, matter.read, …):
select public.user_permission_codes(f.id) as permissions
from public.firms f
where f.slug = 'angelo-marikit';