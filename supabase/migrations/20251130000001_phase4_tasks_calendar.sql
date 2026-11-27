-- CounselOne Phase 4 — M03 Tasks, deadlines (calendar events)

create type public.task_status as enum ('todo', 'in_progress', 'blocked', 'done', 'cancelled');
create type public.task_priority as enum ('low', 'normal', 'high', 'urgent');
create type public.calendar_event_kind as enum ('deadline', 'hearing', 'meeting', 'reminder', 'other');

-- ---------------------------------------------------------------------------
-- Tasks
-- ---------------------------------------------------------------------------

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  matter_id uuid not null references public.matters (id) on delete cascade,
  title text not null,
  description text,
  status public.task_status not null default 'todo',
  priority public.task_priority not null default 'normal',
  assignee_id uuid references auth.users (id) on delete set null,
  created_by uuid references auth.users (id),
  due_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index tasks_firm_idx on public.tasks (firm_id);
create index tasks_matter_idx on public.tasks (firm_id, matter_id);
create index tasks_assignee_idx on public.tasks (firm_id, assignee_id) where status not in ('done', 'cancelled');
create index tasks_due_idx on public.tasks (firm_id, due_at) where status not in ('done', 'cancelled');

-- ---------------------------------------------------------------------------
-- Calendar events (deadlines & firm/matter dates)
-- ---------------------------------------------------------------------------

create table public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  matter_id uuid references public.matters (id) on delete cascade,
  title text not null,
  description text,
  kind public.calendar_event_kind not null default 'deadline',
  starts_at timestamptz not null,
  ends_at timestamptz,
  all_day boolean not null default false,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index calendar_events_firm_starts_idx on public.calendar_events (firm_id, starts_at);
create index calendar_events_matter_idx on public.calendar_events (firm_id, matter_id);

-- ---------------------------------------------------------------------------
-- Access helpers
-- ---------------------------------------------------------------------------

create or replace function public.user_can_access_task(p_firm_id uuid, p_task_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.tasks t
    where t.id = p_task_id
      and t.firm_id = p_firm_id
      and public.has_active_firm_membership(p_firm_id)
      and public.has_permission(p_firm_id, 'task.read')
      and public.user_can_access_matter(p_firm_id, t.matter_id)
  );
$$;

create or replace function public.user_can_access_calendar_event(p_firm_id uuid, p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.calendar_events e
    where e.id = p_event_id
      and e.firm_id = p_firm_id
      and public.has_active_firm_membership(p_firm_id)
      and public.has_permission(p_firm_id, 'calendar.read')
      and (
        e.matter_id is null
        or public.user_can_access_matter(p_firm_id, e.matter_id)
      )
  );
$$;

create or replace function public.firm_member_user_ids(p_firm_id uuid)
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select fm.user_id
  from public.firm_memberships fm
  where fm.firm_id = p_firm_id
    and fm.status = 'active';
$$;

-- ---------------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------------

insert into public.permissions (code, resource, action, description) values
  ('task.read', 'task', 'read', 'View tasks'),
  ('task.create', 'task', 'create', 'Create tasks'),
  ('task.edit', 'task', 'edit', 'Edit tasks and status'),
  ('task.assign', 'task', 'assign', 'Assign tasks to team members'),
  ('calendar.read', 'calendar', 'read', 'View calendar and deadlines'),
  ('calendar.create', 'calendar', 'create', 'Create calendar events and deadlines'),
  ('calendar.edit', 'calendar', 'edit', 'Edit calendar events')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code in (
  'task.read', 'task.create', 'task.edit', 'task.assign',
  'calendar.read', 'calendar.create', 'calendar.edit'
)
where r.code in ('managing_partner', 'firm_admin', 'lawyer', 'paralegal', 'legal_secretary')
on conflict do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code in ('task.read', 'calendar.read')
where r.code = 'accounting_officer'
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.tasks enable row level security;
alter table public.calendar_events enable row level security;

create policy tasks_select on public.tasks for select to authenticated
  using (public.user_can_access_task(firm_id, id));

create policy tasks_insert on public.tasks for insert to authenticated
  with check (
    public.has_active_firm_membership(firm_id)
    and public.has_permission(firm_id, 'task.create')
    and public.user_can_access_matter(firm_id, matter_id)
    and (
      assignee_id is null
      or assignee_id in (select public.firm_member_user_ids(firm_id))
    )
  );

create policy tasks_update on public.tasks for update to authenticated
  using (
    public.has_permission(firm_id, 'task.edit')
    and public.user_can_access_task(firm_id, id)
  );

create policy calendar_events_select on public.calendar_events for select to authenticated
  using (public.user_can_access_calendar_event(firm_id, id));

create policy calendar_events_insert on public.calendar_events for insert to authenticated
  with check (
    public.has_active_firm_membership(firm_id)
    and public.has_permission(firm_id, 'calendar.create')
    and (
      matter_id is null
      or public.user_can_access_matter(firm_id, matter_id)
    )
  );

create policy calendar_events_update on public.calendar_events for update to authenticated
  using (
    public.has_permission(firm_id, 'calendar.edit')
    and public.user_can_access_calendar_event(firm_id, id)
  );

-- ---------------------------------------------------------------------------
-- RPCs (stable write path)
-- ---------------------------------------------------------------------------

create or replace function public.create_task(
  p_firm_id uuid,
  p_matter_id uuid,
  p_title text,
  p_description text default null,
  p_priority public.task_priority default 'normal',
  p_assignee_id uuid default null,
  p_due_at timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
begin
  if v_user is null then raise exception 'not_authenticated'; end if;
  if not public.has_active_firm_membership(p_firm_id) then raise exception 'no_active_membership'; end if;
  if not public.has_permission(p_firm_id, 'task.create') then raise exception 'missing_task_create'; end if;
  if not public.user_can_access_matter(p_firm_id, p_matter_id) then raise exception 'matter_access_denied'; end if;
  if p_assignee_id is not null and p_assignee_id not in (select public.firm_member_user_ids(p_firm_id)) then
    raise exception 'invalid_assignee';
  end if;
  if not public.has_permission(p_firm_id, 'task.assign') and p_assignee_id is distinct from v_user then
    raise exception 'missing_task_assign';
  end if;

  insert into public.tasks (firm_id, matter_id, title, description, priority, assignee_id, created_by, due_at)
  values (p_firm_id, p_matter_id, trim(p_title), nullif(trim(coalesce(p_description, '')), ''), p_priority, p_assignee_id, v_user, p_due_at)
  returning id into v_id;

  perform public.log_audit_event(p_firm_id, 'task.created', 'task', v_id, jsonb_build_object('matter_id', p_matter_id));
  return v_id;
end;
$$;

create or replace function public.update_task_status(p_firm_id uuid, p_task_id uuid, p_status public.task_status)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_permission(p_firm_id, 'task.edit') then raise exception 'missing_task_edit'; end if;
  if not public.user_can_access_task(p_firm_id, p_task_id) then raise exception 'task_access_denied'; end if;

  update public.tasks
  set
    status = p_status,
    completed_at = case when p_status = 'done' then coalesce(completed_at, now()) else null end,
    updated_at = now()
  where id = p_task_id and firm_id = p_firm_id;

  perform public.log_audit_event(p_firm_id, 'task.status_updated', 'task', p_task_id, jsonb_build_object('status', p_status));
end;
$$;

create or replace function public.create_calendar_event(
  p_firm_id uuid,
  p_title text,
  p_starts_at timestamptz,
  p_matter_id uuid default null,
  p_description text default null,
  p_kind public.calendar_event_kind default 'deadline',
  p_ends_at timestamptz default null,
  p_all_day boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
begin
  if v_user is null then raise exception 'not_authenticated'; end if;
  if not public.has_active_firm_membership(p_firm_id) then raise exception 'no_active_membership'; end if;
  if not public.has_permission(p_firm_id, 'calendar.create') then raise exception 'missing_calendar_create'; end if;
  if p_matter_id is not null and not public.user_can_access_matter(p_firm_id, p_matter_id) then
    raise exception 'matter_access_denied';
  end if;

  insert into public.calendar_events (firm_id, matter_id, title, description, kind, starts_at, ends_at, all_day, created_by)
  values (
    p_firm_id,
    p_matter_id,
    trim(p_title),
    nullif(trim(coalesce(p_description, '')), ''),
    p_kind,
    p_starts_at,
    p_ends_at,
    coalesce(p_all_day, false),
    v_user
  )
  returning id into v_id;

  perform public.log_audit_event(p_firm_id, 'calendar_event.created', 'calendar_event', v_id, '{}'::jsonb);
  return v_id;
end;
$$;

create trigger tasks_set_updated_at
before update on public.tasks
for each row execute function public.set_updated_at();

create trigger calendar_events_set_updated_at
before update on public.calendar_events
for each row execute function public.set_updated_at();

grant select, insert, update on public.tasks to authenticated;
grant select, insert, update on public.calendar_events to authenticated;

grant execute on function public.user_can_access_task(uuid, uuid) to authenticated;
grant execute on function public.user_can_access_calendar_event(uuid, uuid) to authenticated;
grant execute on function public.firm_member_user_ids(uuid) to authenticated;
grant execute on function public.create_task(uuid, uuid, text, text, public.task_priority, uuid, timestamptz) to authenticated;
grant execute on function public.update_task_status(uuid, uuid, public.task_status) to authenticated;
grant execute on function public.create_calendar_event(uuid, text, timestamptz, uuid, text, public.calendar_event_kind, timestamptz, boolean) to authenticated;