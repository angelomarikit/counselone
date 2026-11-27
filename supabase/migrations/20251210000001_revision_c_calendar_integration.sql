-- CounselOne Revision 001 Phase C — calendar provider integrations (Google / Microsoft)

create type public.calendar_provider as enum ('google', 'microsoft');

create type public.calendar_integration_status as enum (
  'pending',
  'connected',
  'error',
  'disconnected',
  'revoked'
);

create table public.calendar_integrations (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  provider public.calendar_provider not null,
  account_email text,
  status public.calendar_integration_status not null default 'pending',
  selected_calendar_id text,
  selected_calendar_name text,
  available_calendars jsonb not null default '[]'::jsonb,
  sync_enabled boolean not null default true,
  sync_tasks boolean not null default false,
  share_settings jsonb not null default jsonb_build_object(
    'title_mode', 'generic',
    'include_description', false,
    'include_matter_ref', false
  ),
  last_sync_at timestamptz,
  last_sync_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calendar_integrations_firm_user_provider unique (firm_id, user_id, provider)
);

create index calendar_integrations_firm_user_idx on public.calendar_integrations (firm_id, user_id);

create table public.calendar_integration_secrets (
  integration_id uuid primary key references public.calendar_integrations (id) on delete cascade,
  access_token text not null,
  refresh_token text,
  token_expires_at timestamptz,
  token_scope text,
  updated_at timestamptz not null default now()
);

create table public.calendar_event_mappings (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  integration_id uuid not null references public.calendar_integrations (id) on delete cascade,
  source_type text not null check (source_type in ('event', 'task')),
  source_id uuid not null,
  external_event_id text not null,
  external_calendar_id text not null,
  external_etag text,
  last_pushed_at timestamptz not null default now(),
  source_updated_at timestamptz not null,
  constraint calendar_event_mappings_integration_source unique (integration_id, source_type, source_id)
);

create index calendar_event_mappings_integration_idx on public.calendar_event_mappings (integration_id);

alter table public.calendar_integrations enable row level security;
alter table public.calendar_integration_secrets enable row level security;
alter table public.calendar_event_mappings enable row level security;

-- Integrations: users see only their connections in firms where they are active members.
create policy calendar_integrations_select on public.calendar_integrations
  for select to authenticated
  using (
    user_id = auth.uid()
    and public.has_active_firm_membership(firm_id)
  );

-- Secrets: no client access (edge functions use service role).
-- Mappings: readable by integration owner only.
create policy calendar_event_mappings_select on public.calendar_event_mappings
  for select to authenticated
  using (
    exists (
      select 1
      from public.calendar_integrations i
      where i.id = integration_id
        and i.user_id = auth.uid()
        and public.has_active_firm_membership(i.firm_id)
    )
  );

create trigger calendar_integrations_set_updated_at
before update on public.calendar_integrations
for each row execute function public.set_updated_at();

grant select on public.calendar_integrations to authenticated;
grant select on public.calendar_event_mappings to authenticated;

-- List integrations for the current user (no tokens).
create or replace function public.list_my_calendar_integrations(p_firm_id uuid)
returns setof public.calendar_integrations
language plpgsql
security definer
set search_path = public
stable
as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not public.has_active_firm_membership(p_firm_id) then raise exception 'no_active_membership'; end if;
  if not public.has_permission(p_firm_id, 'calendar.read') then raise exception 'missing_calendar_create'; end if;

  return query
  select i.*
  from public.calendar_integrations i
  where i.firm_id = p_firm_id
    and i.user_id = auth.uid()
  order by i.provider;
end;
$$;

create or replace function public.update_calendar_integration_settings(
  p_firm_id uuid,
  p_integration_id uuid,
  p_selected_calendar_id text default null,
  p_sync_enabled boolean default null,
  p_sync_tasks boolean default null,
  p_share_settings jsonb default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.calendar_integrations%rowtype;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not public.has_active_firm_membership(p_firm_id) then raise exception 'no_active_membership'; end if;
  if not public.has_permission(p_firm_id, 'calendar.read') then raise exception 'missing_calendar_create'; end if;

  select * into v_row
  from public.calendar_integrations
  where id = p_integration_id and firm_id = p_firm_id and user_id = auth.uid();

  if not found then raise exception 'integration_not_found'; end if;

  update public.calendar_integrations
  set
    selected_calendar_id = coalesce(nullif(trim(p_selected_calendar_id), ''), selected_calendar_id),
    selected_calendar_name = case
      when p_selected_calendar_id is not null then (
        select coalesce(cal->>'summary', cal->>'name', selected_calendar_name)
        from jsonb_array_elements(available_calendars) cal
        where cal->>'id' = nullif(trim(p_selected_calendar_id), '')
        limit 1
      )
      else selected_calendar_name
    end,
    sync_enabled = coalesce(p_sync_enabled, sync_enabled),
    sync_tasks = coalesce(p_sync_tasks, sync_tasks),
    share_settings = coalesce(p_share_settings, share_settings),
    updated_at = now()
  where id = p_integration_id;
end;
$$;

create or replace function public.disconnect_calendar_integration(p_firm_id uuid, p_integration_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not public.has_active_firm_membership(p_firm_id) then raise exception 'no_active_membership'; end if;
  if not public.has_permission(p_firm_id, 'calendar.read') then raise exception 'missing_calendar_create'; end if;

  if not exists (
    select 1 from public.calendar_integrations
    where id = p_integration_id and firm_id = p_firm_id and user_id = auth.uid()
  ) then
    raise exception 'integration_not_found';
  end if;

  perform public.log_audit_event(
    p_firm_id,
    'calendar_integration.disconnected',
    'calendar_integration',
    p_integration_id,
    '{}'::jsonb
  );

  delete from public.calendar_integrations
  where id = p_integration_id
    and firm_id = p_firm_id
    and user_id = auth.uid();
end;
$$;

grant execute on function public.list_my_calendar_integrations(uuid) to authenticated;
grant execute on function public.update_calendar_integration_settings(uuid, uuid, text, boolean, boolean, jsonb) to authenticated;
grant execute on function public.disconnect_calendar_integration(uuid, uuid) to authenticated;