-- CounselOne Revision 001 Phase A — Matter terminology, case_title, litigation archive

alter table public.matters
  add column if not exists case_title text;

comment on column public.matters.title is 'Firm matter name (general)';
comment on column public.matters.reference_number is 'Firm internal matter number';
comment on column public.matters.case_title is 'Official court case title (litigation only)';
comment on column public.matters.docket_number is 'Official court-assigned docket/case number';

-- Optional backfill: preserve court-style title where legacy data mixed title + docket/court
update public.matters
set case_title = title
where matter_category = 'litigation'
  and case_title is null
  and (docket_number is not null or court_name is not null);

create table if not exists public.matter_litigation_snapshots (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  matter_id uuid not null references public.matters (id) on delete cascade,
  snapshot jsonb not null,
  reason text,
  archived_by uuid references auth.users (id),
  archived_at timestamptz not null default now()
);

create index if not exists matter_litigation_snapshots_matter_idx
  on public.matter_litigation_snapshots (matter_id, archived_at desc);

alter table public.matter_litigation_snapshots enable row level security;

create policy matter_litigation_snapshots_select on public.matter_litigation_snapshots
  for select to authenticated
  using (public.user_can_access_matter(firm_id, matter_id));

-- Writes only via SECURITY DEFINER RPC (no direct insert policy for authenticated)

create or replace function public.archive_and_clear_matter_litigation(
  p_matter_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_matter public.matters%rowtype;
  v_snapshot jsonb;
  v_has_data boolean;
begin
  select * into v_matter from public.matters where id = p_matter_id for update;
  if not found then
    raise exception 'Matter not found';
  end if;

  if not public.has_permission(v_matter.firm_id, 'matter.edit') then
    raise exception 'Unauthorized';
  end if;

  if not public.user_can_access_matter(v_matter.firm_id, p_matter_id) then
    raise exception 'Unauthorized';
  end if;

  v_has_data := coalesce(v_matter.case_title, v_matter.docket_number, v_matter.court_name,
    v_matter.court_branch, v_matter.court_city, v_matter.court_province,
    v_matter.case_type, v_matter.court_type, v_matter.jurisdiction) is not null
    or v_matter.client_role is distinct from 'unknown';

  if v_has_data then
    v_snapshot := jsonb_build_object(
      'case_title', v_matter.case_title,
      'docket_number', v_matter.docket_number,
      'court_name', v_matter.court_name,
      'court_branch', v_matter.court_branch,
      'court_city', v_matter.court_city,
      'court_province', v_matter.court_province,
      'case_type', v_matter.case_type,
      'court_type', v_matter.court_type,
      'jurisdiction', v_matter.jurisdiction,
      'client_role', v_matter.client_role,
      'matter_category', v_matter.matter_category
    );

    insert into public.matter_litigation_snapshots (firm_id, matter_id, snapshot, reason, archived_by)
    values (v_matter.firm_id, p_matter_id, v_snapshot, p_reason, auth.uid());

    perform public.log_audit_event(
      v_matter.firm_id,
      'matter.litigation_archived',
      'matter',
      p_matter_id,
      jsonb_build_object('reason', p_reason)
    );
  end if;

  update public.matters
  set
    case_title = null,
    docket_number = null,
    court_name = null,
    court_branch = null,
    court_city = null,
    court_province = null,
    case_type = null,
    court_type = null,
    jurisdiction = null,
    client_role = 'unknown'::public.matter_client_role,
    updated_at = now()
  where id = p_matter_id;

  return jsonb_build_object('archived', v_has_data, 'matter_id', p_matter_id);
end;
$$;

grant execute on function public.archive_and_clear_matter_litigation(uuid, text) to authenticated;