-- Optional receipt / OR number recorded beside uploaded receipt files

alter table public.expenses
  add column if not exists receipt_reference text;

comment on column public.expenses.receipt_reference is 'Printed receipt or invoice number from vendor (optional).';

drop function if exists public.create_expense(uuid, uuid, text, numeric, date, text, uuid, boolean, char);

create or replace function public.create_expense(
  p_firm_id uuid,
  p_matter_id uuid,
  p_description text,
  p_amount numeric,
  p_expense_date date default current_date,
  p_vendor text default null,
  p_category_id uuid default null,
  p_billable boolean default true,
  p_currency char(3) default null,
  p_receipt_reference text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_currency char(3);
  v_id uuid;
begin
  if v_user is null then raise exception 'not_authenticated'; end if;
  if not public.has_permission(p_firm_id, 'expense.create') then raise exception 'missing_expense_create'; end if;
  if not public.user_can_access_matter(p_firm_id, p_matter_id) then raise exception 'matter_access_denied'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'invalid_amount'; end if;
  if nullif(trim(coalesce(p_description, '')), '') is null then raise exception 'missing_description'; end if;

  if p_currency is not null then
    v_currency := public.normalize_currency_code(p_currency::text);
  else
    select public.normalize_currency_code(default_currency::text) into v_currency from public.firms where id = p_firm_id;
  end if;

  insert into public.expenses (
    firm_id, matter_id, category_id, expense_date, vendor, description,
    amount, currency, billable, status, receipt_reference, created_by
  ) values (
    p_firm_id, p_matter_id, p_category_id, coalesce(p_expense_date, current_date),
    nullif(trim(coalesce(p_vendor, '')), ''),
    trim(p_description),
    round(p_amount, 2), v_currency, coalesce(p_billable, true), 'draft',
    nullif(trim(coalesce(p_receipt_reference, '')), ''),
    v_user
  ) returning id into v_id;

  perform public.log_audit_event(p_firm_id, 'expense.created', 'expense', v_id, jsonb_build_object('matter_id', p_matter_id));
  return v_id;
end;
$$;

grant execute on function public.create_expense(uuid, uuid, text, numeric, date, text, uuid, boolean, char, text) to authenticated;

create or replace function public.update_expense_receipt_reference(
  p_firm_id uuid,
  p_expense_id uuid,
  p_receipt_reference text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_exp public.expenses%rowtype;
begin
  if not public.has_permission(p_firm_id, 'expense.create') then raise exception 'missing_expense_create'; end if;
  if not public.user_can_access_expense(p_firm_id, p_expense_id) then raise exception 'expense_access_denied'; end if;

  select * into v_exp from public.expenses where id = p_expense_id and firm_id = p_firm_id for update;
  if v_exp.status <> 'draft' then raise exception 'expense_not_draft'; end if;

  update public.expenses
  set receipt_reference = nullif(trim(coalesce(p_receipt_reference, '')), ''),
      updated_at = now()
  where id = p_expense_id;
end;
$$;

grant execute on function public.update_expense_receipt_reference(uuid, uuid, text) to authenticated;