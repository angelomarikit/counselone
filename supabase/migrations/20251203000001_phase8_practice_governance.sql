-- CounselOne Phase 8 — Practice groups (E01/E02 MVP) + governance (M09 UI)

-- ---------------------------------------------------------------------------
-- Offices & practice groups
-- ---------------------------------------------------------------------------

create table public.offices (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  name text not null,
  code text not null,
  city text,
  country_code char(2),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint offices_firm_code_unique unique (firm_id, code)
);

create index offices_firm_idx on public.offices (firm_id);

create table public.practice_groups (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  office_id uuid references public.offices (id) on delete set null,
  practice_area_id uuid references public.practice_areas (id) on delete set null,
  name text not null,
  code text not null,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint practice_groups_firm_code_unique unique (firm_id, code)
);

create index practice_groups_firm_idx on public.practice_groups (firm_id);

create table public.practice_group_members (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  practice_group_id uuid not null references public.practice_groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  member_title text,
  joined_at timestamptz not null default now(),
  constraint practice_group_members_unique unique (practice_group_id, user_id)
);

create index practice_group_members_group_idx on public.practice_group_members (practice_group_id);
create index practice_group_members_user_idx on public.practice_group_members (firm_id, user_id);

alter table public.matters
  add column if not exists office_id uuid references public.offices (id) on delete set null,
  add column if not exists practice_group_id uuid references public.practice_groups (id) on delete set null;

create index matters_practice_group_idx on public.matters (firm_id, practice_group_id);

-- ---------------------------------------------------------------------------
-- Access helpers
-- ---------------------------------------------------------------------------

create or replace function public.user_in_practice_group(p_firm_id uuid, p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.practice_group_members pgm
    where pgm.firm_id = p_firm_id
      and pgm.practice_group_id = p_group_id
      and pgm.user_id = auth.uid()
  );
$$;

create or replace function public.user_can_access_matter(p_firm_id uuid, p_matter_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.matters m
    where m.id = p_matter_id
      and m.firm_id = p_firm_id
      and public.has_active_firm_membership(p_firm_id)
      and public.has_permission(p_firm_id, 'matter.read')
      and (
        m.practice_group_id is null
        or public.has_permission(p_firm_id, 'matter.manage')
        or public.user_in_practice_group(p_firm_id, m.practice_group_id)
        or exists (
          select 1 from public.matter_members mm
          where mm.matter_id = m.id and mm.user_id = auth.uid()
        )
      )
      and (
        not m.is_restricted
        or public.has_permission(p_firm_id, 'matter.manage')
        or exists (
          select 1 from public.matter_members mm
          where mm.matter_id = m.id and mm.user_id = auth.uid()
        )
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------------

insert into public.permissions (code, resource, action, description) values
  ('practice.read', 'practice', 'read', 'View offices and practice groups'),
  ('practice.manage', 'practice', 'manage', 'Configure offices, practice groups and assignments'),
  ('governance.read', 'governance', 'read', 'View roles, permissions and access rules')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code in ('practice.read', 'practice.manage', 'governance.read')
where r.code in ('managing_partner', 'firm_admin')
on conflict do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code in ('practice.read', 'governance.read')
where r.code in ('lawyer', 'paralegal', 'legal_secretary', 'accounting_officer')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- RPCs — Practice configuration
-- ---------------------------------------------------------------------------

create or replace function public.upsert_office(
  p_firm_id uuid,
  p_name text,
  p_code text,
  p_office_id uuid default null,
  p_city text default null,
  p_country_code char(2) default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not public.has_permission(p_firm_id, 'practice.manage') then raise exception 'missing_practice_manage'; end if;
  if nullif(trim(p_name), '') is null or nullif(trim(p_code), '') is null then raise exception 'missing_fields'; end if;

  if p_office_id is not null then
    update public.offices
    set name = trim(p_name), code = lower(trim(p_code)), city = p_city, country_code = p_country_code, updated_at = now()
    where id = p_office_id and firm_id = p_firm_id
    returning id into v_id;
    if v_id is null then raise exception 'office_not_found'; end if;
  else
    insert into public.offices (firm_id, name, code, city, country_code)
    values (p_firm_id, trim(p_name), lower(trim(p_code)), p_city, p_country_code)
    returning id into v_id;
  end if;

  perform public.log_audit_event(p_firm_id, 'office.upsert', 'office', v_id, jsonb_build_object('code', lower(trim(p_code))));
  return v_id;
end;
$$;

create or replace function public.upsert_practice_group(
  p_firm_id uuid,
  p_name text,
  p_code text,
  p_group_id uuid default null,
  p_office_id uuid default null,
  p_practice_area_id uuid default null,
  p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not public.has_permission(p_firm_id, 'practice.manage') then raise exception 'missing_practice_manage'; end if;
  if nullif(trim(p_name), '') is null or nullif(trim(p_code), '') is null then raise exception 'missing_fields'; end if;

  if p_office_id is not null and not exists (select 1 from public.offices where id = p_office_id and firm_id = p_firm_id) then
    raise exception 'office_not_found';
  end if;

  if p_group_id is not null then
    update public.practice_groups
    set name = trim(p_name), code = lower(trim(p_code)), office_id = p_office_id,
        practice_area_id = p_practice_area_id, description = p_description, updated_at = now()
    where id = p_group_id and firm_id = p_firm_id
    returning id into v_id;
    if v_id is null then raise exception 'group_not_found'; end if;
  else
    insert into public.practice_groups (firm_id, office_id, practice_area_id, name, code, description)
    values (p_firm_id, p_office_id, p_practice_area_id, trim(p_name), lower(trim(p_code)), p_description)
    returning id into v_id;
  end if;

  perform public.log_audit_event(p_firm_id, 'practice_group.upsert', 'practice_group', v_id, '{}'::jsonb);
  return v_id;
end;
$$;

create or replace function public.set_practice_group_member(
  p_firm_id uuid,
  p_group_id uuid,
  p_user_id uuid,
  p_add boolean default true,
  p_member_title text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_permission(p_firm_id, 'practice.manage') then raise exception 'missing_practice_manage'; end if;
  if not exists (select 1 from public.practice_groups where id = p_group_id and firm_id = p_firm_id) then
    raise exception 'group_not_found';
  end if;
  if not exists (
    select 1 from public.firm_memberships fm
    where fm.firm_id = p_firm_id and fm.user_id = p_user_id and fm.status = 'active'
  ) then
    raise exception 'not_firm_member';
  end if;

  if p_add then
    insert into public.practice_group_members (firm_id, practice_group_id, user_id, member_title)
    values (p_firm_id, p_group_id, p_user_id, p_member_title)
    on conflict (practice_group_id, user_id) do update set member_title = excluded.member_title;
  else
    delete from public.practice_group_members
    where firm_id = p_firm_id and practice_group_id = p_group_id and user_id = p_user_id;
  end if;

  perform public.log_audit_event(p_firm_id, 'practice_group.member', 'practice_group', p_group_id,
    jsonb_build_object('user_id', p_user_id, 'add', p_add));
end;
$$;

create or replace function public.assign_matter_practice_group(
  p_firm_id uuid,
  p_matter_id uuid,
  p_practice_group_id uuid default null,
  p_office_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_permission(p_firm_id, 'matter.manage') then raise exception 'missing_matter_manage'; end if;
  if not public.user_can_access_matter(p_firm_id, p_matter_id) then raise exception 'matter_access_denied'; end if;

  if p_practice_group_id is not null
     and not exists (select 1 from public.practice_groups where id = p_practice_group_id and firm_id = p_firm_id) then
    raise exception 'group_not_found';
  end if;
  if p_office_id is not null and not exists (select 1 from public.offices where id = p_office_id and firm_id = p_firm_id) then
    raise exception 'office_not_found';
  end if;

  update public.matters
  set practice_group_id = p_practice_group_id, office_id = p_office_id, updated_at = now()
  where id = p_matter_id and firm_id = p_firm_id;

  perform public.log_audit_event(p_firm_id, 'matter.practice_group', 'matter', p_matter_id,
    jsonb_build_object('practice_group_id', p_practice_group_id, 'office_id', p_office_id));
end;
$$;

-- ---------------------------------------------------------------------------
-- RPCs — Governance (roles & matter access)
-- ---------------------------------------------------------------------------

create or replace function public.set_membership_roles(
  p_firm_id uuid,
  p_membership_id uuid,
  p_role_codes text[]
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_mid uuid;
  v_role text;
  v_rid uuid;
begin
  if not public.has_permission(p_firm_id, 'team.manage') then raise exception 'missing_team_manage'; end if;

  select id into v_mid from public.firm_memberships
  where id = p_membership_id and firm_id = p_firm_id and status in ('active', 'invited');
  if v_mid is null then raise exception 'membership_not_found'; end if;

  delete from public.membership_roles where membership_id = p_membership_id;

  foreach v_role in array coalesce(p_role_codes, array[]::text[])
  loop
    select id into v_rid from public.roles where code = trim(v_role) and is_system = true;
    if v_rid is not null then
      insert into public.membership_roles (membership_id, role_id, assigned_by)
      values (p_membership_id, v_rid, auth.uid())
      on conflict do nothing;
    end if;
  end loop;

  perform public.log_audit_event(p_firm_id, 'governance.roles', 'firm_membership', p_membership_id,
    jsonb_build_object('roles', p_role_codes));
end;
$$;

create or replace function public.set_matter_team_member(
  p_firm_id uuid,
  p_matter_id uuid,
  p_user_id uuid,
  p_add boolean default true,
  p_member_role text default 'lawyer'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_permission(p_firm_id, 'matter.manage') then raise exception 'missing_matter_manage'; end if;
  if not exists (select 1 from public.matters where id = p_matter_id and firm_id = p_firm_id) then
    raise exception 'matter_not_found';
  end if;

  if p_add then
    if not exists (
      select 1 from public.firm_memberships fm
      where fm.firm_id = p_firm_id and fm.user_id = p_user_id and fm.status = 'active'
    ) then
      raise exception 'not_firm_member';
    end if;
    insert into public.matter_members (firm_id, matter_id, user_id, member_role, assigned_by)
    values (p_firm_id, p_matter_id, p_user_id, coalesce(nullif(trim(p_member_role), ''), 'lawyer'), auth.uid())
    on conflict (matter_id, user_id) do update set member_role = excluded.member_role;
  else
    delete from public.matter_members
    where firm_id = p_firm_id and matter_id = p_matter_id and user_id = p_user_id;
  end if;

  perform public.log_audit_event(p_firm_id, 'governance.matter_member', 'matter', p_matter_id,
    jsonb_build_object('user_id', p_user_id, 'add', p_add));
end;
$$;

create or replace function public.set_matter_restricted(
  p_firm_id uuid,
  p_matter_id uuid,
  p_is_restricted boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_permission(p_firm_id, 'matter.manage') then raise exception 'missing_matter_manage'; end if;
  update public.matters set is_restricted = p_is_restricted, updated_at = now()
  where id = p_matter_id and firm_id = p_firm_id;
  if not found then raise exception 'matter_not_found'; end if;
  perform public.log_audit_event(p_firm_id, 'governance.matter_restricted', 'matter', p_matter_id,
    jsonb_build_object('is_restricted', p_is_restricted));
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.offices enable row level security;
alter table public.practice_groups enable row level security;
alter table public.practice_group_members enable row level security;

create policy offices_select on public.offices for select to authenticated
  using (public.has_active_firm_membership(firm_id) and public.has_permission(firm_id, 'practice.read'));

create policy practice_groups_select on public.practice_groups for select to authenticated
  using (public.has_active_firm_membership(firm_id) and public.has_permission(firm_id, 'practice.read'));

create policy practice_group_members_select on public.practice_group_members for select to authenticated
  using (public.has_active_firm_membership(firm_id) and public.has_permission(firm_id, 'practice.read'));

create trigger offices_set_updated_at before update on public.offices
for each row execute function public.set_updated_at();

create trigger practice_groups_set_updated_at before update on public.practice_groups
for each row execute function public.set_updated_at();

grant select on public.offices to authenticated;
grant select on public.practice_groups to authenticated;
grant select on public.practice_group_members to authenticated;

grant execute on function public.user_in_practice_group(uuid, uuid) to authenticated;
grant execute on function public.upsert_office(uuid, text, text, uuid, text, char) to authenticated;
grant execute on function public.upsert_practice_group(uuid, text, text, uuid, uuid, uuid, text) to authenticated;
grant execute on function public.set_practice_group_member(uuid, uuid, uuid, boolean, text) to authenticated;
grant execute on function public.assign_matter_practice_group(uuid, uuid, uuid, uuid) to authenticated;
grant execute on function public.set_membership_roles(uuid, uuid, text[]) to authenticated;
grant execute on function public.set_matter_team_member(uuid, uuid, uuid, boolean, text) to authenticated;
grant execute on function public.set_matter_restricted(uuid, uuid, boolean) to authenticated;