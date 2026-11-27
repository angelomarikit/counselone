-- CounselOne Phase 2 — M01 Matters, M08 Contacts & Intake

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------

create type public.contact_kind as enum ('person', 'organization');
create type public.matter_status as enum ('draft', 'active', 'on_hold', 'closed', 'archived');
create type public.matter_party_role as enum (
  'client', 'opposing_party', 'opposing_counsel', 'witness', 'related_party', 'other'
);
create type public.lead_status as enum ('new', 'qualified', 'conflict_review', 'cleared', 'declined', 'converted');
create type public.conflict_decision as enum ('pending', 'cleared', 'declined');
create type public.note_visibility as enum ('internal', 'team', 'restricted');

-- ---------------------------------------------------------------------------
-- Practice areas
-- ---------------------------------------------------------------------------

create table public.practice_areas (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  name text not null,
  code text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint practice_areas_firm_code_unique unique (firm_id, code)
);

create index practice_areas_firm_idx on public.practice_areas (firm_id);

-- ---------------------------------------------------------------------------
-- Contacts (CRM)
-- ---------------------------------------------------------------------------

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  kind public.contact_kind not null default 'person',
  display_name text not null,
  email text,
  phone text,
  organization_name text,
  job_title text,
  address_line text,
  city text,
  region text,
  country_code char(2),
  notes text,
  is_client boolean not null default false,
  archived_at timestamptz,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index contacts_firm_idx on public.contacts (firm_id);
create index contacts_firm_name_idx on public.contacts (firm_id, lower(display_name));
create index contacts_firm_email_idx on public.contacts (firm_id, lower(email));

create table public.contact_aliases (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  contact_id uuid not null references public.contacts (id) on delete cascade,
  alias text not null,
  created_at timestamptz not null default now()
);

create unique index contact_aliases_contact_alias_idx on public.contact_aliases (contact_id, lower(alias));

create index contact_aliases_firm_alias_idx on public.contact_aliases (firm_id, lower(alias));

-- ---------------------------------------------------------------------------
-- Matters
-- ---------------------------------------------------------------------------

create table public.matters (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  reference_number text not null,
  title text not null,
  description text,
  status public.matter_status not null default 'draft',
  practice_area_id uuid references public.practice_areas (id) on delete set null,
  client_contact_id uuid references public.contacts (id) on delete set null,
  responsible_user_id uuid references auth.users (id) on delete set null,
  opened_on date,
  closed_on date,
  court_name text,
  court_branch text,
  docket_number text,
  jurisdiction text,
  is_restricted boolean not null default false,
  source_lead_id uuid,
  archived_at timestamptz,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint matters_firm_reference_unique unique (firm_id, reference_number)
);

create index matters_firm_idx on public.matters (firm_id);
create index matters_firm_status_idx on public.matters (firm_id, status);
create index matters_docket_idx on public.matters (firm_id, docket_number);
create index matters_client_idx on public.matters (firm_id, client_contact_id);

create table public.matter_members (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  matter_id uuid not null references public.matters (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  member_role text not null default 'lawyer',
  assigned_at timestamptz not null default now(),
  assigned_by uuid references auth.users (id),
  constraint matter_members_unique unique (matter_id, user_id)
);

create index matter_members_matter_idx on public.matter_members (matter_id);
create index matter_members_user_idx on public.matter_members (user_id);

create table public.matter_parties (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  matter_id uuid not null references public.matters (id) on delete cascade,
  contact_id uuid not null references public.contacts (id) on delete restrict,
  party_role public.matter_party_role not null,
  notes text,
  created_at timestamptz not null default now(),
  constraint matter_parties_unique unique (matter_id, contact_id, party_role)
);

create index matter_parties_matter_idx on public.matter_parties (matter_id);

create table public.matter_notes (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  matter_id uuid not null references public.matters (id) on delete cascade,
  author_id uuid not null references auth.users (id),
  body text not null,
  visibility public.note_visibility not null default 'team',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index matter_notes_matter_idx on public.matter_notes (matter_id, created_at desc);

create table public.matter_status_history (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  matter_id uuid not null references public.matters (id) on delete cascade,
  from_status public.matter_status,
  to_status public.matter_status not null,
  reason text,
  changed_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

create index matter_status_history_matter_idx on public.matter_status_history (matter_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Intake / leads
-- ---------------------------------------------------------------------------

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  status public.lead_status not null default 'new',
  source text,
  title text not null,
  description text,
  primary_contact_name text,
  primary_contact_email text,
  primary_contact_phone text,
  primary_contact_id uuid references public.contacts (id) on delete set null,
  owner_user_id uuid references auth.users (id),
  archived_at timestamptz,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index leads_firm_status_idx on public.leads (firm_id, status);

create table public.lead_parties (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  lead_id uuid not null references public.leads (id) on delete cascade,
  party_name text not null,
  party_email text,
  party_role text,
  created_at timestamptz not null default now()
);

create index lead_parties_lead_idx on public.lead_parties (lead_id);

create table public.conflict_checks (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  lead_id uuid not null references public.leads (id) on delete cascade,
  decision public.conflict_decision not null default 'pending',
  rationale text,
  reviewer_id uuid references auth.users (id),
  reviewed_at timestamptz,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  constraint conflict_checks_lead_unique unique (lead_id)
);

create table public.conflict_matches (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  conflict_check_id uuid not null references public.conflict_checks (id) on delete cascade,
  match_type text not null,
  matched_name text not null,
  matched_contact_id uuid references public.contacts (id) on delete set null,
  matched_matter_id uuid references public.matters (id) on delete set null,
  is_restricted_hint boolean not null default false,
  created_at timestamptz not null default now()
);

create index conflict_matches_check_idx on public.conflict_matches (conflict_check_id);

create table public.lead_conversions (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  lead_id uuid not null references public.leads (id) on delete restrict,
  matter_id uuid not null references public.matters (id) on delete restrict,
  contact_id uuid references public.contacts (id),
  converted_by uuid not null references auth.users (id),
  converted_at timestamptz not null default now(),
  constraint lead_conversions_lead_unique unique (lead_id)
);

-- FK lead source on matters
alter table public.matters
  add constraint matters_source_lead_fkey
  foreign key (source_lead_id) references public.leads (id) on delete set null;

-- ---------------------------------------------------------------------------
-- Phase 2 permissions
-- ---------------------------------------------------------------------------

insert into public.permissions (code, resource, action, description) values
  ('matter.read', 'matter', 'read', 'View matters'),
  ('matter.create', 'matter', 'create', 'Create matters'),
  ('matter.edit', 'matter', 'edit', 'Edit matters'),
  ('matter.archive', 'matter', 'archive', 'Archive or close matters'),
  ('matter.manage', 'matter', 'manage', 'Manage restricted matter access'),
  ('contact.read', 'contact', 'read', 'View contacts'),
  ('contact.create', 'contact', 'create', 'Create contacts'),
  ('contact.edit', 'contact', 'edit', 'Edit contacts'),
  ('contact.archive', 'contact', 'archive', 'Archive contacts'),
  ('intake.read', 'intake', 'read', 'View leads and intake'),
  ('intake.create', 'intake', 'create', 'Create leads'),
  ('intake.manage', 'intake', 'manage', 'Qualify and assign leads'),
  ('conflict.review', 'conflict', 'review', 'Review conflict checks'),
  ('lead.convert', 'lead', 'convert', 'Convert cleared leads to matters')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where r.code in ('managing_partner', 'firm_admin')
  and p.code in (
    'matter.read', 'matter.create', 'matter.edit', 'matter.archive', 'matter.manage',
    'contact.read', 'contact.create', 'contact.edit', 'contact.archive',
    'intake.read', 'intake.create', 'intake.manage', 'conflict.review', 'lead.convert'
  )
on conflict do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code in (
  'matter.read', 'matter.create', 'matter.edit',
  'contact.read', 'contact.create', 'contact.edit',
  'intake.read', 'intake.create', 'conflict.review'
)
where r.code = 'lawyer'
on conflict do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code in (
  'matter.read', 'contact.read', 'contact.create', 'contact.edit', 'intake.read', 'intake.create'
)
where r.code in ('paralegal', 'legal_secretary')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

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
        not m.is_restricted
        or public.has_permission(p_firm_id, 'matter.manage')
        or exists (
          select 1 from public.matter_members mm
          where mm.matter_id = m.id and mm.user_id = auth.uid()
        )
      )
  );
$$;

create or replace function public.next_matter_reference(p_firm_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_year text;
  v_seq int;
begin
  if not public.has_permission(p_firm_id, 'matter.create') then
    raise exception 'Unauthorized';
  end if;
  v_year := to_char(current_date, 'YYYY');
  select count(*) + 1 into v_seq
  from public.matters
  where firm_id = p_firm_id
    and reference_number like 'M-' || v_year || '-%';
  return 'M-' || v_year || '-' || lpad(v_seq::text, 4, '0');
end;
$$;

create or replace function public.run_lead_conflict_check(p_lead_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lead public.leads%rowtype;
  v_check_id uuid;
  v_name text;
begin
  select * into v_lead from public.leads where id = p_lead_id for update;
  if not found then raise exception 'Lead not found'; end if;
  if not public.has_permission(v_lead.firm_id, 'conflict.review')
     and not public.has_permission(v_lead.firm_id, 'intake.manage') then
    raise exception 'Unauthorized';
  end if;

  insert into public.conflict_checks (firm_id, lead_id, created_by)
  values (v_lead.firm_id, v_lead.id, auth.uid())
  on conflict (lead_id) do update set created_at = conflict_checks.created_at
  returning id into v_check_id;

  delete from public.conflict_matches where conflict_check_id = v_check_id;

  for v_name in
    select distinct lower(trim(x)) as nm
    from (
      select v_lead.primary_contact_name as x
      union all select lp.party_name from public.lead_parties lp where lp.lead_id = v_lead.id
    ) s
    where x is not null and trim(x) <> ''
  loop
    insert into public.conflict_matches (firm_id, conflict_check_id, match_type, matched_name, matched_contact_id)
    select v_lead.firm_id, v_check_id, 'contact', c.display_name, c.id
    from public.contacts c
    where c.firm_id = v_lead.firm_id and c.archived_at is null
      and (lower(c.display_name) = v_name or lower(coalesce(c.email, '')) = v_name)
    on conflict do nothing;

    insert into public.conflict_matches (firm_id, conflict_check_id, match_type, matched_name, matched_contact_id)
    select v_lead.firm_id, v_check_id, 'alias', ca.alias, c.id
    from public.contact_aliases ca
    join public.contacts c on c.id = ca.contact_id
    where ca.firm_id = v_lead.firm_id and lower(ca.alias) = v_name;

    insert into public.conflict_matches (
      firm_id, conflict_check_id, match_type, matched_name, matched_matter_id, is_restricted_hint
    )
    select
      v_lead.firm_id,
      v_check_id,
      'matter_party',
      v_name,
      case when public.user_can_access_matter(m.firm_id, m.id) then m.id else null end,
      m.is_restricted
    from public.matter_parties mp
    join public.contacts c on c.id = mp.contact_id
    join public.matters m on m.id = mp.matter_id
    where mp.firm_id = v_lead.firm_id
      and lower(c.display_name) = v_name;
  end loop;

  update public.leads set status = 'conflict_review', updated_at = now() where id = v_lead.id;

  perform public.log_audit_event(v_lead.firm_id, 'lead.conflict_check_run', 'lead', v_lead.id);

  return v_check_id;
end;
$$;

create or replace function public.record_conflict_decision(
  p_lead_id uuid,
  p_decision public.conflict_decision,
  p_rationale text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lead public.leads%rowtype;
begin
  if p_decision not in ('cleared', 'declined') then
    raise exception 'Invalid decision';
  end if;
  select * into v_lead from public.leads where id = p_lead_id;
  if not found then raise exception 'Lead not found'; end if;
  if not public.has_permission(v_lead.firm_id, 'conflict.review') then
    raise exception 'Unauthorized';
  end if;

  update public.conflict_checks
  set decision = p_decision, rationale = p_rationale, reviewer_id = auth.uid(), reviewed_at = now()
  where lead_id = p_lead_id;

  update public.leads
  set status = case when p_decision = 'cleared' then 'cleared' else 'declined' end::public.lead_status,
      updated_at = now()
  where id = p_lead_id;

  perform public.log_audit_event(v_lead.firm_id, 'lead.conflict_decision', 'lead', p_lead_id,
    jsonb_build_object('decision', p_decision));
end;
$$;

create or replace function public.convert_lead_to_matter(p_lead_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lead public.leads%rowtype;
  v_contact_id uuid;
  v_matter_id uuid;
  v_ref text;
begin
  select * into v_lead from public.leads where id = p_lead_id for update;
  if not found then raise exception 'Lead not found'; end if;
  if not public.has_permission(v_lead.firm_id, 'lead.convert') then
    raise exception 'Unauthorized';
  end if;
  if v_lead.status <> 'cleared' then
    raise exception 'Lead must be cleared before conversion';
  end if;
  if exists (select 1 from public.lead_conversions where lead_id = p_lead_id) then
    raise exception 'Lead already converted';
  end if;

  if v_lead.primary_contact_id is not null then
    v_contact_id := v_lead.primary_contact_id;
  else
    insert into public.contacts (
      firm_id, kind, display_name, email, phone, is_client, created_by
    )
    values (
      v_lead.firm_id,
      'person',
      coalesce(nullif(trim(v_lead.primary_contact_name), ''), v_lead.title),
      nullif(trim(v_lead.primary_contact_email), ''),
      nullif(trim(v_lead.primary_contact_phone), ''),
      true,
      auth.uid()
    )
    returning id into v_contact_id;
  end if;

  v_ref := public.next_matter_reference(v_lead.firm_id);

  insert into public.matters (
    firm_id, reference_number, title, description, status, client_contact_id,
    responsible_user_id, opened_on, source_lead_id, created_by
  )
  values (
    v_lead.firm_id,
    v_ref,
    v_lead.title,
    v_lead.description,
    'active',
    v_contact_id,
    coalesce(v_lead.owner_user_id, auth.uid()),
    current_date,
    v_lead.id,
    auth.uid()
  )
  returning id into v_matter_id;

  insert into public.matter_members (firm_id, matter_id, user_id, member_role, assigned_by)
  values (v_lead.firm_id, v_matter_id, coalesce(v_lead.owner_user_id, auth.uid()), 'responsible', auth.uid())
  on conflict do nothing;

  insert into public.matter_parties (firm_id, matter_id, contact_id, party_role)
  values (v_lead.firm_id, v_matter_id, v_contact_id, 'client')
  on conflict do nothing;

  insert into public.lead_conversions (firm_id, lead_id, matter_id, contact_id, converted_by)
  values (v_lead.firm_id, v_lead.id, v_matter_id, v_contact_id, auth.uid());

  update public.leads set status = 'converted', updated_at = now() where id = v_lead.id;

  perform public.log_audit_event(v_lead.firm_id, 'lead.converted', 'matter', v_matter_id);

  return jsonb_build_object('matter_id', v_matter_id, 'contact_id', v_contact_id, 'reference_number', v_ref);
end;
$$;

grant execute on function public.user_can_access_matter(uuid, uuid) to authenticated;
grant execute on function public.next_matter_reference(uuid) to authenticated;
grant execute on function public.run_lead_conflict_check(uuid) to authenticated;
grant execute on function public.record_conflict_decision(uuid, public.conflict_decision, text) to authenticated;
grant execute on function public.convert_lead_to_matter(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

create trigger contacts_set_updated_at
before update on public.contacts
for each row execute function public.set_updated_at();

create trigger matters_set_updated_at
before update on public.matters
for each row execute function public.set_updated_at();

create trigger leads_set_updated_at
before update on public.leads
for each row execute function public.set_updated_at();

create trigger matter_notes_set_updated_at
before update on public.matter_notes
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.practice_areas enable row level security;
alter table public.contacts enable row level security;
alter table public.contact_aliases enable row level security;
alter table public.matters enable row level security;
alter table public.matter_members enable row level security;
alter table public.matter_parties enable row level security;
alter table public.matter_notes enable row level security;
alter table public.matter_status_history enable row level security;
alter table public.leads enable row level security;
alter table public.lead_parties enable row level security;
alter table public.conflict_checks enable row level security;
alter table public.conflict_matches enable row level security;
alter table public.lead_conversions enable row level security;

-- Practice areas
create policy practice_areas_select on public.practice_areas for select to authenticated
  using (public.has_active_firm_membership(firm_id));
create policy practice_areas_write on public.practice_areas for all to authenticated
  using (public.has_permission(firm_id, 'matter.manage'))
  with check (public.has_permission(firm_id, 'matter.manage'));

-- Contacts
create policy contacts_select on public.contacts for select to authenticated
  using (public.has_active_firm_membership(firm_id) and public.has_permission(firm_id, 'contact.read'));
create policy contacts_insert on public.contacts for insert to authenticated
  with check (public.has_permission(firm_id, 'contact.create'));
create policy contacts_update on public.contacts for update to authenticated
  using (public.has_permission(firm_id, 'contact.edit'));
create policy contact_aliases_select on public.contact_aliases for select to authenticated
  using (public.has_active_firm_membership(firm_id) and public.has_permission(firm_id, 'contact.read'));
create policy contact_aliases_write on public.contact_aliases for all to authenticated
  using (public.has_permission(firm_id, 'contact.edit'))
  with check (public.has_permission(firm_id, 'contact.edit'));

-- Matters
create policy matters_select on public.matters for select to authenticated
  using (public.user_can_access_matter(firm_id, id));
create policy matters_insert on public.matters for insert to authenticated
  with check (public.has_permission(firm_id, 'matter.create'));
create policy matters_update on public.matters for update to authenticated
  using (public.user_can_access_matter(firm_id, id) and public.has_permission(firm_id, 'matter.edit'));

create policy matter_members_select on public.matter_members for select to authenticated
  using (public.user_can_access_matter(firm_id, matter_id));
create policy matter_members_write on public.matter_members for all to authenticated
  using (public.has_permission(firm_id, 'matter.manage'));

create policy matter_parties_select on public.matter_parties for select to authenticated
  using (public.user_can_access_matter(firm_id, matter_id));
create policy matter_parties_write on public.matter_parties for all to authenticated
  using (public.user_can_access_matter(firm_id, matter_id) and public.has_permission(firm_id, 'matter.edit'));

create policy matter_notes_select on public.matter_notes for select to authenticated
  using (public.user_can_access_matter(firm_id, matter_id));
create policy matter_notes_insert on public.matter_notes for insert to authenticated
  with check (public.user_can_access_matter(firm_id, matter_id) and author_id = auth.uid());
create policy matter_notes_update on public.matter_notes for update to authenticated
  using (author_id = auth.uid() and public.user_can_access_matter(firm_id, matter_id));

create policy matter_status_history_select on public.matter_status_history for select to authenticated
  using (public.user_can_access_matter(firm_id, matter_id));

-- Leads / intake
create policy leads_select on public.leads for select to authenticated
  using (public.has_active_firm_membership(firm_id) and public.has_permission(firm_id, 'intake.read'));
create policy leads_insert on public.leads for insert to authenticated
  with check (public.has_permission(firm_id, 'intake.create'));
create policy leads_update on public.leads for update to authenticated
  using (public.has_permission(firm_id, 'intake.manage') or public.has_permission(firm_id, 'conflict.review'));

create policy lead_parties_select on public.lead_parties for select to authenticated
  using (public.has_active_firm_membership(firm_id) and public.has_permission(firm_id, 'intake.read'));
create policy lead_parties_write on public.lead_parties for all to authenticated
  using (public.has_permission(firm_id, 'intake.create'));

create policy conflict_checks_select on public.conflict_checks for select to authenticated
  using (public.has_active_firm_membership(firm_id) and public.has_permission(firm_id, 'intake.read'));
create policy conflict_matches_select on public.conflict_matches for select to authenticated
  using (public.has_active_firm_membership(firm_id) and public.has_permission(firm_id, 'intake.read'));

create policy lead_conversions_select on public.lead_conversions for select to authenticated
  using (public.has_active_firm_membership(firm_id) and public.has_permission(firm_id, 'intake.read'));

-- Grants for API
grant select, insert, update, delete on public.practice_areas to authenticated;
grant select, insert, update, delete on public.contacts to authenticated;
grant select, insert, update, delete on public.contact_aliases to authenticated;
grant select, insert, update, delete on public.matters to authenticated;
grant select, insert, update, delete on public.matter_members to authenticated;
grant select, insert, update, delete on public.matter_parties to authenticated;
grant select, insert, update, delete on public.matter_notes to authenticated;
grant select, insert on public.matter_status_history to authenticated;
grant select, insert, update, delete on public.leads to authenticated;
grant select, insert, update, delete on public.lead_parties to authenticated;
grant select, insert, update on public.conflict_checks to authenticated;
grant select, insert, delete on public.conflict_matches to authenticated;
grant select, insert on public.lead_conversions to authenticated;

-- Default practice areas seed helper (per firm via app or manual)
-- Firms can insert their own practice_areas through matter.manage permission