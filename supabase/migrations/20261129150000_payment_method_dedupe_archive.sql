-- One active row per processor type (except custom); archive API for admins

-- Keep the oldest row per type; archive duplicates
with ranked as (
  select id, row_number() over (partition by method_type order by created_at, id) as rn
  from public.platform_payment_methods
  where not archived
)
update public.platform_payment_methods m
set archived = true, enabled = false, updated_by = null
from ranked r
where m.id = r.id and r.rn > 1;

create unique index if not exists platform_payment_methods_one_type_active_idx
  on public.platform_payment_methods (method_type)
  where (not archived and method_type <> 'custom'::public.platform_payment_method_type);

create or replace function public.platform_upsert_payment_method(
  p_id uuid,
  p_method_type public.platform_payment_method_type,
  p_name text,
  p_account_holder text default '',
  p_account_number text default '',
  p_bank_name text default null,
  p_instructions text default '',
  p_notes text default null,
  p_sort_order int default 0,
  p_enabled boolean default false,
  p_archived boolean default false,
  p_qr_storage_path text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := p_id;
  v_conflict uuid;
begin
  if not public.is_platform_admin() then
    raise exception 'platform_admin_required';
  end if;

  if p_method_type is distinct from 'custom'::public.platform_payment_method_type then
    select m.id into v_conflict
    from public.platform_payment_methods m
    where m.method_type = p_method_type
      and not m.archived
      and (v_id is null or m.id is distinct from v_id)
    limit 1;
    if v_conflict is not null then
      raise exception 'payment_method_type_exists';
    end if;
  end if;

  if v_id is null then
    insert into public.platform_payment_methods (
      method_type, name, account_holder, account_number, bank_name, instructions, notes,
      sort_order, enabled, archived, qr_storage_path, updated_by
    ) values (
      p_method_type, trim(p_name), coalesce(p_account_holder, ''), coalesce(p_account_number, ''),
      nullif(trim(p_bank_name), ''), coalesce(p_instructions, ''), nullif(trim(p_notes), ''),
      coalesce(p_sort_order, 0), coalesce(p_enabled, false), coalesce(p_archived, false),
      nullif(trim(p_qr_storage_path), ''), auth.uid()
    )
    returning id into v_id;
  else
    update public.platform_payment_methods set
      method_type = p_method_type,
      name = trim(p_name),
      account_holder = coalesce(p_account_holder, ''),
      account_number = coalesce(p_account_number, ''),
      bank_name = nullif(trim(p_bank_name), ''),
      instructions = coalesce(p_instructions, ''),
      notes = nullif(trim(p_notes), ''),
      sort_order = coalesce(p_sort_order, 0),
      enabled = coalesce(p_enabled, false),
      archived = coalesce(p_archived, false),
      qr_storage_path = nullif(trim(p_qr_storage_path), ''),
      updated_by = auth.uid()
    where id = v_id;
    if not found then
      raise exception 'payment_method_not_found';
    end if;
  end if;

  return v_id;
end;
$$;

create or replace function public.platform_archive_payment_method(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'platform_admin_required';
  end if;

  update public.platform_payment_methods
  set archived = true, enabled = false, updated_by = auth.uid()
  where id = p_id;

  if not found then
    raise exception 'payment_method_not_found';
  end if;
end;
$$;

grant execute on function public.platform_archive_payment_method(uuid) to authenticated;