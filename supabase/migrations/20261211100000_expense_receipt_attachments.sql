-- Expense receipt attachments (images / PDF) in private firm storage

create table if not exists public.expense_attachments (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  expense_id uuid not null references public.expenses (id) on delete cascade,
  file_name text not null,
  storage_path text not null,
  byte_size bigint not null check (byte_size > 0 and byte_size <= 10485760),
  mime_type text,
  upload_status text not null default 'pending'
    check (upload_status in ('pending', 'ready', 'failed')),
  uploaded_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  constraint expense_attachments_storage_path_unique unique (storage_path)
);

create index if not exists expense_attachments_expense_idx on public.expense_attachments (expense_id);
create index if not exists expense_attachments_firm_idx on public.expense_attachments (firm_id);

alter table public.expense_attachments enable row level security;

grant select on public.expense_attachments to authenticated;

drop policy if exists expense_attachments_select on public.expense_attachments;
create policy expense_attachments_select on public.expense_attachments
  for select to authenticated
  using (public.user_can_access_expense(firm_id, expense_id) and upload_status = 'ready');

-- ---------------------------------------------------------------------------
-- Storage bucket
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'firm-expense-receipts',
  'firm-expense-receipts',
  false,
  10485760,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']::text[]
)
on conflict (id) do update
set
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists firm_expense_receipts_select on storage.objects;
create policy firm_expense_receipts_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'firm-expense-receipts'
    and exists (
      select 1
      from public.expense_attachments ea
      where ea.storage_path = storage.objects.name
        and ea.upload_status = 'ready'
        and public.user_can_access_expense(ea.firm_id, ea.expense_id)
    )
  );

drop policy if exists firm_expense_receipts_insert on storage.objects;
create policy firm_expense_receipts_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'firm-expense-receipts'
    and exists (
      select 1
      from public.expense_attachments ea
      where ea.storage_path = storage.objects.name
        and ea.upload_status = 'pending'
        and ea.uploaded_by = auth.uid()
        and public.has_permission(ea.firm_id, 'expense.create')
    )
  );

drop policy if exists firm_expense_receipts_delete on storage.objects;
create policy firm_expense_receipts_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'firm-expense-receipts'
    and exists (
      select 1
      from public.expense_attachments ea
      join public.expenses e on e.id = ea.expense_id
      where ea.storage_path = storage.objects.name
        and e.status = 'draft'
        and public.has_permission(ea.firm_id, 'expense.create')
        and public.user_can_access_expense(ea.firm_id, ea.expense_id)
    )
  );

-- ---------------------------------------------------------------------------
-- Upload RPCs
-- ---------------------------------------------------------------------------

create or replace function public.register_expense_receipt_upload(
  p_firm_id uuid,
  p_expense_id uuid,
  p_file_name text,
  p_byte_size bigint,
  p_mime_type text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_exp public.expenses%rowtype;
  v_id uuid := gen_random_uuid();
  v_safe text;
  v_path text;
begin
  if v_user is null then raise exception 'not_authenticated'; end if;
  if not public.has_permission(p_firm_id, 'expense.create') then raise exception 'missing_expense_create'; end if;
  if not public.user_can_access_expense(p_firm_id, p_expense_id) then raise exception 'expense_access_denied'; end if;

  select * into v_exp from public.expenses where id = p_expense_id and firm_id = p_firm_id;
  if v_exp.status <> 'draft' then raise exception 'expense_not_draft'; end if;
  if p_byte_size is null or p_byte_size <= 0 or p_byte_size > 10485760 then raise exception 'invalid_file_size'; end if;

  v_safe := regexp_replace(coalesce(nullif(trim(p_file_name), ''), 'receipt'), '[^\w.\-]+', '_', 'g');
  v_path := p_firm_id::text || '/' || p_expense_id::text || '/' || v_id::text || '/' || v_safe;

  insert into public.expense_attachments (
    id, firm_id, expense_id, file_name, storage_path, byte_size, mime_type, upload_status, uploaded_by
  ) values (
    v_id, p_firm_id, p_expense_id, coalesce(nullif(trim(p_file_name), ''), v_safe),
    v_path, p_byte_size, nullif(trim(coalesce(p_mime_type, '')), ''), 'pending', v_user
  );

  return jsonb_build_object('attachment_id', v_id, 'storage_path', v_path);
end;
$$;

create or replace function public.complete_expense_receipt_upload(
  p_firm_id uuid,
  p_attachment_id uuid,
  p_success boolean default true
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.expense_attachments%rowtype;
begin
  select * into v_row
  from public.expense_attachments
  where id = p_attachment_id and firm_id = p_firm_id
  for update;

  if v_row.id is null then raise exception 'attachment_not_found'; end if;
  if v_row.uploaded_by is distinct from auth.uid() and not public.has_permission(p_firm_id, 'expense.approve') then
    raise exception 'attachment_access_denied';
  end if;
  if not public.user_can_access_expense(p_firm_id, v_row.expense_id) then raise exception 'expense_access_denied'; end if;

  if coalesce(p_success, true) then
    update public.expense_attachments set upload_status = 'ready' where id = p_attachment_id;
    perform public.log_audit_event(
      p_firm_id, 'expense.receipt_attached', 'expense', v_row.expense_id,
      jsonb_build_object('attachment_id', p_attachment_id, 'file_name', v_row.file_name)
    );
  else
    delete from public.expense_attachments where id = p_attachment_id;
  end if;
end;
$$;

grant execute on function public.register_expense_receipt_upload(uuid, uuid, text, bigint, text) to authenticated;
grant execute on function public.complete_expense_receipt_upload(uuid, uuid, boolean) to authenticated;