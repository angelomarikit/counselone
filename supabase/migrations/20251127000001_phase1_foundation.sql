-- CounselOne Phase 1 — Foundation schema, RBAC seed, RLS, audit

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Enumerations
-- ---------------------------------------------------------------------------

create type public.membership_status as enum ('active', 'invited', 'suspended', 'deactivated');
create type public.invitation_status as enum ('pending', 'accepted', 'revoked', 'expired');
create type public.firm_status as enum ('active', 'suspended', 'archived');

-- ---------------------------------------------------------------------------
-- Profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  avatar_url text,
  phone text,
  job_title text,
  timezone text not null default 'UTC',
  locale text not null default 'en',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_email_unique unique (email)
);

create index profiles_email_idx on public.profiles (email);

-- ---------------------------------------------------------------------------
-- Platform administrators (no automatic firm data access)
-- ---------------------------------------------------------------------------

create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  granted_by uuid references auth.users (id),
  granted_at timestamptz not null default now(),
  notes text
);

-- ---------------------------------------------------------------------------
-- Firms (tenants)
-- ---------------------------------------------------------------------------

create table public.firms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null,
  status public.firm_status not null default 'active',
  legal_name text,
  registration_number text,
  default_currency char(3) not null default 'USD',
  timezone text not null default 'UTC',
  logo_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint firms_slug_unique unique (slug),
  constraint firms_slug_format check (slug ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$')
);

create index firms_status_idx on public.firms (status);

-- ---------------------------------------------------------------------------
-- Roles & permissions (system-wide catalog; firm may reference by code)
-- ---------------------------------------------------------------------------

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  display_name text not null,
  description text,
  is_system boolean not null default true,
  firm_id uuid references public.firms (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint roles_firm_scope check (
    (is_system = true and firm_id is null) or (is_system = false and firm_id is not null)
  )
);

create table public.permissions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  resource text not null,
  action text not null,
  description text,
  created_at timestamptz not null default now()
);

create table public.role_permissions (
  role_id uuid not null references public.roles (id) on delete cascade,
  permission_id uuid not null references public.permissions (id) on delete cascade,
  primary key (role_id, permission_id)
);

-- ---------------------------------------------------------------------------
-- Firm memberships
-- ---------------------------------------------------------------------------

create table public.firm_memberships (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status public.membership_status not null default 'invited',
  invited_at timestamptz,
  joined_at timestamptz,
  deactivated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint firm_memberships_unique unique (firm_id, user_id)
);

create index firm_memberships_firm_idx on public.firm_memberships (firm_id);
create index firm_memberships_user_idx on public.firm_memberships (user_id);
create index firm_memberships_status_idx on public.firm_memberships (status);

create table public.membership_roles (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.firm_memberships (id) on delete cascade,
  role_id uuid not null references public.roles (id) on delete restrict,
  assigned_at timestamptz not null default now(),
  assigned_by uuid references auth.users (id),
  constraint membership_roles_unique unique (membership_id, role_id)
);

create index membership_roles_membership_idx on public.membership_roles (membership_id);

-- ---------------------------------------------------------------------------
-- Invitations
-- ---------------------------------------------------------------------------

create table public.firm_invitations (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  email text not null,
  role_id uuid not null references public.roles (id) on delete restrict,
  token_hash text not null,
  status public.invitation_status not null default 'pending',
  invited_by uuid not null references auth.users (id),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id),
  message text,
  created_at timestamptz not null default now(),
  constraint firm_invitations_token_hash_unique unique (token_hash)
);

create index firm_invitations_firm_idx on public.firm_invitations (firm_id);
create index firm_invitations_email_idx on public.firm_invitations (email);
create index firm_invitations_status_idx on public.firm_invitations (status);

-- ---------------------------------------------------------------------------
-- Audit events (append-only for application users)
-- ---------------------------------------------------------------------------

create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid references public.firms (id) on delete set null,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  correlation_id uuid,
  ip_address inet,
  user_agent text,
  created_at timestamptz not null default now()
);

create index audit_events_firm_created_idx on public.audit_events (firm_id, created_at desc);
create index audit_events_actor_idx on public.audit_events (actor_id);
create index audit_events_entity_idx on public.audit_events (entity_type, entity_id);

-- ---------------------------------------------------------------------------
-- Helper functions (security definer, search_path locked)
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger firms_set_updated_at
before update on public.firms
for each row execute function public.set_updated_at();

create trigger firm_memberships_set_updated_at
before update on public.firm_memberships
for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.platform_admins pa where pa.user_id = auth.uid()
  );
$$;

create or replace function public.is_profile_active()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select p.is_active from public.profiles p where p.id = auth.uid()),
    false
  );
$$;

create or replace function public.has_active_firm_membership(p_firm_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.firm_memberships fm
    where fm.firm_id = p_firm_id
      and fm.user_id = auth.uid()
      and fm.status = 'active'
  );
$$;

create or replace function public.user_permission_codes(p_firm_id uuid)
returns setof text
language sql
stable
security definer
set search_path = public
as $$
  select distinct perm.code
  from public.firm_memberships fm
  join public.membership_roles mr on mr.membership_id = fm.id
  join public.role_permissions rp on rp.role_id = mr.role_id
  join public.permissions perm on perm.id = rp.permission_id
  where fm.firm_id = p_firm_id
    and fm.user_id = auth.uid()
    and fm.status = 'active';
$$;

create or replace function public.has_permission(p_firm_id uuid, p_permission_code text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_permission_codes(p_firm_id) codes where codes = p_permission_code
  );
$$;

create or replace function public.log_audit_event(
  p_firm_id uuid,
  p_action text,
  p_entity_type text,
  p_entity_id uuid default null,
  p_metadata jsonb default '{}'::jsonb,
  p_correlation_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if not public.is_profile_active() then
    raise exception 'User account is deactivated';
  end if;
  if p_firm_id is not null and not public.has_active_firm_membership(p_firm_id) and not public.is_platform_admin() then
    raise exception 'Unauthorized firm context';
  end if;

  insert into public.audit_events (
    firm_id, actor_id, action, entity_type, entity_id, metadata, correlation_id
  )
  values (
    p_firm_id, auth.uid(), p_action, p_entity_type, p_entity_id, coalesce(p_metadata, '{}'::jsonb), p_correlation_id
  )
  returning id into v_id;

  return v_id;
end;
$$;

-- Platform admin: provision firm + initial managing partner invitation
create or replace function public.provision_firm(
  p_name text,
  p_slug text,
  p_owner_email text,
  p_legal_name text default null,
  p_default_currency char(3) default 'USD',
  p_timezone text default 'UTC'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_firm_id uuid;
  v_role_id uuid;
  v_raw_token text;
  v_token_hash text;
  v_invitation_id uuid;
begin
  if not public.is_platform_admin() then
    raise exception 'Platform administrator required';
  end if;
  if not public.is_profile_active() then
    raise exception 'User account is deactivated';
  end if;

  insert into public.firms (name, slug, legal_name, default_currency, timezone, created_by)
  values (p_name, lower(p_slug), p_legal_name, coalesce(p_default_currency, 'USD'), coalesce(p_timezone, 'UTC'), auth.uid())
  returning id into v_firm_id;

  select id into v_role_id from public.roles where code = 'managing_partner' limit 1;

  v_raw_token := encode(gen_random_bytes(32), 'hex');
  v_token_hash := encode(digest(v_raw_token, 'sha256'), 'hex');

  insert into public.firm_invitations (
    firm_id, email, role_id, token_hash, invited_by, expires_at, message
  )
  values (
    v_firm_id,
    lower(trim(p_owner_email)),
    v_role_id,
    v_token_hash,
    auth.uid(),
    now() + interval '14 days',
    'Managing partner invitation for new firm workspace'
  )
  returning id into v_invitation_id;

  perform public.log_audit_event(
    v_firm_id,
  'firm.provisioned',
  'firm',
  v_firm_id,
  jsonb_build_object('owner_email', lower(trim(p_owner_email)), 'invitation_id', v_invitation_id)
  );

  return jsonb_build_object(
    'firm_id', v_firm_id,
    'invitation_id', v_invitation_id,
    'invitation_token', v_raw_token
  );
end;
$$;

create or replace function public.create_firm_invitation(
  p_firm_id uuid,
  p_email text,
  p_role_code text,
  p_message text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role_id uuid;
  v_raw_token text;
  v_token_hash text;
  v_invitation_id uuid;
begin
  if not public.is_profile_active() then
    raise exception 'User account is deactivated';
  end if;
  if not public.has_permission(p_firm_id, 'team.invite') and not public.is_platform_admin() then
    raise exception 'Insufficient permissions';
  end if;

  select id into v_role_id from public.roles where code = p_role_code and is_system = true limit 1;
  if v_role_id is null then
    raise exception 'Invalid role';
  end if;

  v_raw_token := encode(gen_random_bytes(32), 'hex');
  v_token_hash := encode(digest(v_raw_token, 'sha256'), 'hex');

  insert into public.firm_invitations (
    firm_id, email, role_id, token_hash, invited_by, expires_at, message
  )
  values (
    p_firm_id,
    lower(trim(p_email)),
    v_role_id,
    v_token_hash,
    auth.uid(),
    now() + interval '14 days',
    p_message
  )
  returning id into v_invitation_id;

  perform public.log_audit_event(
    p_firm_id,
    'team.invitation_created',
    'firm_invitation',
    v_invitation_id,
    jsonb_build_object('email', lower(trim(p_email)), 'role_code', p_role_code)
  );

  return jsonb_build_object('invitation_id', v_invitation_id, 'invitation_token', v_raw_token);
end;
$$;

create or replace function public.accept_firm_invitation(p_raw_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hash text;
  v_inv public.firm_invitations%rowtype;
  v_membership_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if not public.is_profile_active() then
    raise exception 'User account is deactivated';
  end if;

  v_hash := encode(digest(p_raw_token, 'sha256'), 'hex');

  select * into v_inv
  from public.firm_invitations
  where token_hash = v_hash
  for update;

  if not found then
    raise exception 'Invalid invitation';
  end if;

  if v_inv.status <> 'pending' then
    raise exception 'Invitation is not pending';
  end if;

  if v_inv.expires_at < now() then
    update public.firm_invitations set status = 'expired' where id = v_inv.id;
    raise exception 'Invitation has expired';
  end if;

  if lower(trim((select email from public.profiles where id = auth.uid()))) <> lower(trim(v_inv.email)) then
    raise exception 'Invitation email does not match signed-in user';
  end if;

  insert into public.firm_memberships (firm_id, user_id, status, invited_at, joined_at)
  values (v_inv.firm_id, auth.uid(), 'active', v_inv.created_at, now())
  on conflict (firm_id, user_id) do update
  set status = 'active', joined_at = coalesce(public.firm_memberships.joined_at, now()), updated_at = now()
  returning id into v_membership_id;

  insert into public.membership_roles (membership_id, role_id, assigned_by)
  values (v_membership_id, v_inv.role_id, v_inv.invited_by)
  on conflict (membership_id, role_id) do nothing;

  update public.firm_invitations
  set status = 'accepted', accepted_at = now(), accepted_by = auth.uid()
  where id = v_inv.id;

  perform public.log_audit_event(
    v_inv.firm_id,
    'team.invitation_accepted',
    'firm_membership',
    v_membership_id,
    jsonb_build_object('invitation_id', v_inv.id)
  );

  return jsonb_build_object('firm_id', v_inv.firm_id, 'membership_id', v_membership_id);
end;
$$;

revoke all on function public.provision_firm(text, text, text, text, char(3), text) from public;
grant execute on function public.provision_firm(text, text, text, text, char(3), text) to authenticated;

revoke all on function public.create_firm_invitation(uuid, text, text, text) from public;
grant execute on function public.create_firm_invitation(uuid, text, text, text) to authenticated;

revoke all on function public.accept_firm_invitation(text) from public;
grant execute on function public.accept_firm_invitation(text) to authenticated;

revoke all on function public.log_audit_event(uuid, text, text, uuid, jsonb, uuid) from public;
grant execute on function public.log_audit_event(uuid, text, text, uuid, jsonb, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Seed roles & permissions (Phase 1 baseline)
-- ---------------------------------------------------------------------------

insert into public.roles (code, display_name, description, is_system) values
  ('platform_super_admin', 'Platform Super Administrator', 'Platform operations only', true),
  ('managing_partner', 'Managing Partner / Firm Owner', 'Firm-wide leadership', true),
  ('firm_admin', 'Firm Administrator', 'Firm administration', true),
  ('lawyer', 'Lawyer / Attorney', 'Legal practice', true),
  ('paralegal', 'Paralegal', 'Paralegal support', true),
  ('legal_secretary', 'Legal Secretary', 'Administrative legal support', true),
  ('accounting_officer', 'Accounting Officer', 'Financial operations', true);

insert into public.permissions (code, resource, action, description) values
  ('firm.read', 'firm', 'read', 'View firm profile'),
  ('firm.update', 'firm', 'update', 'Update firm settings'),
  ('team.read', 'team', 'read', 'View team members'),
  ('team.invite', 'team', 'invite', 'Invite team members'),
  ('team.manage', 'team', 'manage', 'Manage memberships and roles'),
  ('audit.read', 'audit', 'read', 'View audit history'),
  ('dashboard.read', 'dashboard', 'read', 'View firm overview dashboard'),
  ('settings.read', 'settings', 'read', 'View settings'),
  ('settings.update', 'settings', 'update', 'Update settings');

-- Managing partner & firm admin: broad Phase 1 access
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where r.code in ('managing_partner', 'firm_admin');

-- Lawyer: read-focused Phase 1
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code in ('firm.read', 'team.read', 'dashboard.read', 'settings.read')
where r.code = 'lawyer';

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code in ('firm.read', 'team.read', 'dashboard.read', 'settings.read')
where r.code in ('paralegal', 'legal_secretary');

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code in ('firm.read', 'team.read', 'dashboard.read', 'settings.read', 'audit.read')
where r.code = 'accounting_officer';

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.platform_admins enable row level security;
alter table public.firms enable row level security;
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.firm_memberships enable row level security;
alter table public.membership_roles enable row level security;
alter table public.firm_invitations enable row level security;
alter table public.audit_events enable row level security;

-- Profiles
create policy profiles_select_own on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_platform_admin());

create policy profiles_select_coworkers on public.profiles
  for select to authenticated
  using (
    exists (
      select 1
      from public.firm_memberships fm_self
      join public.firm_memberships fm_other on fm_other.firm_id = fm_self.firm_id
      where fm_self.user_id = auth.uid()
        and fm_self.status = 'active'
        and fm_other.user_id = profiles.id
        and fm_other.status = 'active'
    )
  );

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid() and public.is_profile_active())
  with check (id = auth.uid());

-- Platform admins (self + platform admins)
create policy platform_admins_select on public.platform_admins
  for select to authenticated
  using (user_id = auth.uid() or public.is_platform_admin());

-- Firms
create policy firms_select_member on public.firms
  for select to authenticated
  using (public.has_active_firm_membership(id) or public.is_platform_admin());

create policy firms_update_authorized on public.firms
  for update to authenticated
  using (
    public.is_profile_active()
    and (public.has_permission(id, 'firm.update') or public.is_platform_admin())
  )
  with check (
    public.is_profile_active()
    and (public.has_permission(id, 'firm.update') or public.is_platform_admin())
  );

create policy firms_insert_platform on public.firms
  for insert to authenticated
  with check (public.is_platform_admin() and public.is_profile_active());

-- Catalog tables: read for authenticated
create policy roles_select on public.roles
  for select to authenticated using (true);

create policy permissions_select on public.permissions
  for select to authenticated using (true);

create policy role_permissions_select on public.role_permissions
  for select to authenticated using (true);

-- Memberships
create policy firm_memberships_select on public.firm_memberships
  for select to authenticated
  using (
    public.is_profile_active()
    and (
      user_id = auth.uid()
      or public.has_active_firm_membership(firm_id)
      or public.is_platform_admin()
    )
  );

create policy firm_memberships_update on public.firm_memberships
  for update to authenticated
  using (
    public.is_profile_active()
    and (public.has_permission(firm_id, 'team.manage') or public.is_platform_admin())
  )
  with check (
    public.is_profile_active()
    and (public.has_permission(firm_id, 'team.manage') or public.is_platform_admin())
  );

create policy firm_memberships_insert on public.firm_memberships
  for insert to authenticated
  with check (public.is_platform_admin() and public.is_profile_active());

-- Membership roles
create policy membership_roles_select on public.membership_roles
  for select to authenticated
  using (
    exists (
      select 1 from public.firm_memberships fm
      where fm.id = membership_roles.membership_id
        and (
          fm.user_id = auth.uid()
          or public.has_active_firm_membership(fm.firm_id)
          or public.is_platform_admin()
        )
    )
  );

create policy membership_roles_insert on public.membership_roles
  for insert to authenticated
  with check (
    exists (
      select 1 from public.firm_memberships fm
      where fm.id = membership_roles.membership_id
        and (
          public.has_permission(fm.firm_id, 'team.manage')
          or public.is_platform_admin()
        )
    )
  );

-- Invitations
create policy firm_invitations_select on public.firm_invitations
  for select to authenticated
  using (
    public.is_profile_active()
    and (
      public.has_permission(firm_id, 'team.read')
      or public.has_permission(firm_id, 'team.invite')
      or public.is_platform_admin()
      or lower(email) = lower((select email from public.profiles where id = auth.uid()))
    )
  );

create policy firm_invitations_insert on public.firm_invitations
  for insert to authenticated
  with check (
    public.is_profile_active()
    and (public.has_permission(firm_id, 'team.invite') or public.is_platform_admin())
  );

create policy firm_invitations_update on public.firm_invitations
  for update to authenticated
  using (
    public.is_profile_active()
    and (public.has_permission(firm_id, 'team.manage') or public.is_platform_admin())
  );

-- Audit
create policy audit_events_select on public.audit_events
  for select to authenticated
  using (
    public.is_profile_active()
    and (
      (firm_id is not null and public.has_permission(firm_id, 'audit.read'))
      or public.is_platform_admin()
    )
  );

-- Audit inserts only via log_audit_event() (SECURITY DEFINER). No direct client INSERT policy.

-- No update/delete policies for audit_events (append-only via ordinary users)

-- ---------------------------------------------------------------------------
-- Initial platform admin bootstrap (run manually in SQL editor after first signup)
-- Example: insert into platform_admins (user_id) values ('<auth-user-uuid>');
-- ---------------------------------------------------------------------------

-- API grants (also in 20251127000004_phase1_api_grants.sql for existing projects)
grant usage on schema public to postgres, anon, authenticated, service_role;
grant all on all tables in schema public to postgres, service_role;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.firms to authenticated;
grant select, insert, update, delete on public.firm_memberships to authenticated;
grant select, insert, update, delete on public.membership_roles to authenticated;
grant select on public.roles to authenticated;
grant select on public.permissions to authenticated;
grant select on public.role_permissions to authenticated;
grant select, insert, update on public.firm_invitations to authenticated;
grant select on public.audit_events to authenticated;
grant select on public.platform_admins to authenticated;