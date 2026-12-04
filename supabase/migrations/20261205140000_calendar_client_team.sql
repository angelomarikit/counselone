-- Calendar: link events to clients and tag handling team members.

alter table public.calendar_events
  add column if not exists client_contact_id uuid references public.contacts (id) on delete set null;

create index if not exists calendar_events_client_contact_idx
  on public.calendar_events (firm_id, client_contact_id, starts_at);

create table if not exists public.calendar_event_assignees (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  calendar_event_id uuid not null references public.calendar_events (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  assigned_at timestamptz not null default now(),
  constraint calendar_event_assignees_unique unique (calendar_event_id, user_id)
);

create index calendar_event_assignees_event_idx on public.calendar_event_assignees (calendar_event_id);

alter table public.calendar_event_assignees enable row level security;

create policy calendar_event_assignees_select on public.calendar_event_assignees
  for select to authenticated
  using (public.user_can_access_calendar_event(firm_id, calendar_event_id));

create policy calendar_event_assignees_insert on public.calendar_event_assignees
  for insert to authenticated
  with check (
    public.has_permission(firm_id, 'calendar.create')
    and public.user_can_access_calendar_event(firm_id, calendar_event_id)
    and user_id in (select public.firm_member_user_ids(firm_id))
  );

create policy calendar_event_assignees_delete on public.calendar_event_assignees
  for delete to authenticated
  using (
    public.has_permission(firm_id, 'calendar.edit')
    and public.user_can_access_calendar_event(firm_id, calendar_event_id)
  );

grant select, insert, delete on public.calendar_event_assignees to authenticated;

drop function if exists public.create_calendar_event(
  uuid, text, timestamptz, uuid, text, public.calendar_event_kind, timestamptz, boolean
);

create or replace function public.create_calendar_event(
  p_firm_id uuid,
  p_title text,
  p_starts_at timestamptz,
  p_matter_id uuid default null,
  p_description text default null,
  p_kind public.calendar_event_kind default 'deadline',
  p_ends_at timestamptz default null,
  p_all_day boolean default false,
  p_client_contact_id uuid default null,
  p_assignee_user_ids uuid[] default '{}'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
  v_uid uuid;
begin
  if v_user is null then raise exception 'not_authenticated'; end if;
  if not public.has_active_firm_membership(p_firm_id) then raise exception 'no_active_membership'; end if;
  if not public.has_permission(p_firm_id, 'calendar.create') then raise exception 'missing_calendar_create'; end if;
  if p_matter_id is not null and not public.user_can_access_matter(p_firm_id, p_matter_id) then
    raise exception 'matter_access_denied';
  end if;
  if p_client_contact_id is not null then
    if not exists (
      select 1 from public.contacts c
      where c.id = p_client_contact_id and c.firm_id = p_firm_id and c.archived_at is null
    ) then
      raise exception 'contact_not_found';
    end if;
    if p_matter_id is not null and not public.matter_belongs_to_contact(p_firm_id, p_matter_id, p_client_contact_id) then
      raise exception 'matter_client_mismatch';
    end if;
  end if;

  insert into public.calendar_events (
    firm_id, matter_id, client_contact_id, title, description, kind, starts_at, ends_at, all_day, created_by
  ) values (
    p_firm_id,
    p_matter_id,
    p_client_contact_id,
    trim(p_title),
    nullif(trim(coalesce(p_description, '')), ''),
    p_kind,
    p_starts_at,
    p_ends_at,
    coalesce(p_all_day, false),
    v_user
  )
  returning id into v_id;

  if p_assignee_user_ids is not null then
    foreach v_uid in array p_assignee_user_ids loop
      if v_uid is null then continue; end if;
      if v_uid not in (select public.firm_member_user_ids(p_firm_id)) then
        raise exception 'invalid_assignee';
      end if;
      insert into public.calendar_event_assignees (firm_id, calendar_event_id, user_id)
      values (p_firm_id, v_id, v_uid)
      on conflict do nothing;
    end loop;
  end if;

  perform public.log_audit_event(p_firm_id, 'calendar_event.created', 'calendar_event', v_id, '{}'::jsonb);
  return v_id;
end;
$$;

grant execute on function public.create_calendar_event(
  uuid, text, timestamptz, uuid, text, public.calendar_event_kind, timestamptz, boolean, uuid, uuid[]
) to authenticated;

create or replace function public.list_client_calendar_events(
  p_firm_id uuid,
  p_contact_id uuid,
  p_limit int default 25
)
returns table (
  id uuid,
  title text,
  kind public.calendar_event_kind,
  starts_at timestamptz,
  matter_id uuid
)
language sql
stable
security definer
set search_path = public
as $$
  select e.id, e.title, e.kind, e.starts_at, e.matter_id
  from public.calendar_events e
  where e.firm_id = p_firm_id
    and public.user_can_access_calendar_event(p_firm_id, e.id)
    and (
      e.client_contact_id = p_contact_id
      or (
        e.matter_id is not null
        and public.matter_belongs_to_contact(p_firm_id, e.matter_id, p_contact_id)
      )
    )
  order by e.starts_at asc
  limit greatest(1, least(coalesce(p_limit, 25), 100));
$$;

grant execute on function public.list_client_calendar_events(uuid, uuid, int) to authenticated;