-- CounselOne Revision 001 Phase B — multi-currency helpers and RPC extensions

create or replace function public.normalize_currency_code(p_code text)
returns char(3)
language plpgsql
immutable
as $$
declare
  v text := upper(trim(coalesce(p_code, '')));
begin
  if length(v) <> 3 or v !~ '^[A-Z]{3}$' then
    raise exception 'invalid_currency_code';
  end if;
  return v::char(3);
end;
$$;

drop function if exists public.create_time_entry(uuid, uuid, int, text, text, date, boolean);

create or replace function public.create_time_entry(
  p_firm_id uuid,
  p_matter_id uuid,
  p_duration_minutes int,
  p_description text default null,
  p_activity text default null,
  p_entry_date date default current_date,
  p_billable boolean default true,
  p_currency char(3) default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_rate numeric(18, 2);
  v_currency char(3);
  v_amount numeric(18, 2);
  v_id uuid;
begin
  if v_user is null then raise exception 'not_authenticated'; end if;
  if not public.has_permission(p_firm_id, 'time.create') then raise exception 'missing_time_create'; end if;
  if not public.user_can_access_matter(p_firm_id, p_matter_id) then raise exception 'matter_access_denied'; end if;
  if p_duration_minutes is null or p_duration_minutes <= 0 then raise exception 'invalid_duration'; end if;

  select f.default_currency into v_currency from public.firms f where f.id = p_firm_id;
  select r.rate_per_hour, r.currency into v_rate, v_currency
  from public.resolve_billing_rate(p_firm_id, v_user, p_matter_id) r
  limit 1;

  if v_rate is null then
    v_rate := 2000;
    if v_currency is null then v_currency := coalesce((select default_currency from public.firms where id = p_firm_id), 'PHP'); end if;
  end if;

  if p_currency is not null then
    v_currency := public.normalize_currency_code(p_currency::text);
  else
    v_currency := public.normalize_currency_code(v_currency::text);
  end if;

  v_amount := round((p_duration_minutes::numeric / 60) * v_rate, 2);

  insert into public.time_entries (
    firm_id, matter_id, user_id, entry_date, duration_minutes, activity, description,
    billable, currency, rate_per_hour, amount, created_by
  ) values (
    p_firm_id, p_matter_id, v_user, coalesce(p_entry_date, current_date), p_duration_minutes,
    nullif(trim(coalesce(p_activity, '')), ''),
    nullif(trim(coalesce(p_description, '')), ''),
    coalesce(p_billable, true), v_currency, v_rate, v_amount, v_user
  ) returning id into v_id;

  perform public.log_audit_event(p_firm_id, 'time_entry.created', 'time_entry', v_id, jsonb_build_object('matter_id', p_matter_id));
  return v_id;
end;
$$;

drop function if exists public.create_expense(uuid, uuid, text, numeric, date, text, uuid, boolean);

create or replace function public.create_expense(
  p_firm_id uuid,
  p_matter_id uuid,
  p_description text,
  p_amount numeric,
  p_expense_date date default current_date,
  p_vendor text default null,
  p_category_id uuid default null,
  p_billable boolean default true,
  p_currency char(3) default null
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
    amount, currency, billable, status, created_by
  ) values (
    p_firm_id, p_matter_id, p_category_id, coalesce(p_expense_date, current_date),
    nullif(trim(coalesce(p_vendor, '')), ''),
    trim(p_description),
    round(p_amount, 2), v_currency, coalesce(p_billable, true), 'draft', v_user
  ) returning id into v_id;

  perform public.log_audit_event(p_firm_id, 'expense.created', 'expense', v_id, jsonb_build_object('matter_id', p_matter_id));
  return v_id;
end;
$$;

drop function if exists public.create_cashbook_entry(uuid, public.cashbook_entry_kind, numeric, text, date, uuid, text);

create or replace function public.create_cashbook_entry(
  p_firm_id uuid,
  p_kind public.cashbook_entry_kind,
  p_amount numeric,
  p_description text,
  p_entry_date date default current_date,
  p_matter_id uuid default null,
  p_reference text default null,
  p_currency char(3) default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_currency char(3);
  v_cat_name text;
  v_id uuid;
begin
  if not public.has_permission(p_firm_id, 'cashbook.create') then raise exception 'missing_cashbook_create'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'invalid_amount'; end if;
  if nullif(trim(p_description), '') is null then raise exception 'missing_description'; end if;
  if p_matter_id is not null and not public.user_can_access_matter(p_firm_id, p_matter_id) then
    raise exception 'matter_access_denied';
  end if;

  if p_currency is not null then
    v_currency := public.normalize_currency_code(p_currency::text);
  else
    select public.normalize_currency_code(default_currency::text) into v_currency from public.firms where id = p_firm_id;
  end if;

  v_cat_name := case p_kind
    when 'receipt' then 'Manual receipt'
    when 'disbursement' then 'Manual disbursement'
    else 'Adjustment'
  end;

  insert into public.cashbook_entries (
    firm_id, entry_date, kind, amount, currency, category_id, matter_id,
    description, reference, created_by
  ) values (
    p_firm_id, coalesce(p_entry_date, current_date), p_kind, round(p_amount, 2), v_currency,
    public.cashbook_category_for_firm(p_firm_id, v_cat_name, p_kind),
    p_matter_id, trim(p_description), nullif(trim(coalesce(p_reference, '')), ''), auth.uid()
  ) returning id into v_id;

  perform public.log_audit_event(p_firm_id, 'cashbook.entry_created', 'cashbook_entry', v_id, '{}'::jsonb);
  return v_id;
end;
$$;

create or replace function public.create_draft_invoice_from_unbilled(
  p_firm_id uuid,
  p_matter_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_invoice_id uuid;
  v_currency char(3);
  v_client_contact_id uuid;
  v_subtotal numeric(18, 2) := 0;
  v_te record;
  v_ex record;
  v_line_id uuid;
  v_curr_set text[];
begin
  if v_user is null then raise exception 'not_authenticated'; end if;
  if not public.has_permission(p_firm_id, 'billing.create') then raise exception 'missing_billing_create'; end if;
  if not public.user_can_access_matter(p_firm_id, p_matter_id) then raise exception 'matter_access_denied'; end if;

  select array_agg(distinct c)
  into v_curr_set
  from (
    select te.currency::text as c
    from public.time_entries te
    where te.firm_id = p_firm_id and te.matter_id = p_matter_id and te.billable and te.invoice_line_id is null
    union
    select ex.currency::text as c
    from public.expenses ex
    where ex.firm_id = p_firm_id and ex.matter_id = p_matter_id and ex.billable and ex.status = 'approved' and ex.invoice_line_id is null
  ) u;

  if v_curr_set is not null and array_length(v_curr_set, 1) > 1 then
    raise exception 'mixed_currency_not_allowed';
  end if;

  select m.client_contact_id into v_client_contact_id
  from public.matters m
  where m.id = p_matter_id and m.firm_id = p_firm_id;

  if v_curr_set is not null and array_length(v_curr_set, 1) = 1 then
    v_currency := public.normalize_currency_code(v_curr_set[1]);
  else
    select public.normalize_currency_code(f.default_currency::text) into v_currency
    from public.firms f where f.id = p_firm_id;
  end if;

  insert into public.invoices (firm_id, matter_id, client_contact_id, status, currency, created_by)
  values (p_firm_id, p_matter_id, v_client_contact_id, 'draft', v_currency, v_user)
  returning id into v_invoice_id;

  for v_te in
    select te.*
    from public.time_entries te
    where te.firm_id = p_firm_id
      and te.matter_id = p_matter_id
      and te.billable
      and te.invoice_line_id is null
    for update
  loop
    if v_te.currency is distinct from v_currency then
      delete from public.invoices where id = v_invoice_id;
      raise exception 'mixed_currency_not_allowed';
    end if;
    insert into public.invoice_lines (
      firm_id, invoice_id, time_entry_id, description, quantity_hours, unit_price, line_total
    ) values (
      p_firm_id, v_invoice_id, v_te.id,
      coalesce(v_te.description, v_te.activity, 'Professional services'),
      round(v_te.duration_minutes::numeric / 60, 4), v_te.rate_per_hour, v_te.amount
    ) returning id into v_line_id;
    update public.time_entries set invoice_line_id = v_line_id, updated_at = now() where id = v_te.id;
    v_subtotal := v_subtotal + v_te.amount;
  end loop;

  for v_ex in
    select ex.*
    from public.expenses ex
    where ex.firm_id = p_firm_id
      and ex.matter_id = p_matter_id
      and ex.billable
      and ex.status = 'approved'
      and ex.invoice_line_id is null
    for update
  loop
    if v_ex.currency is distinct from v_currency then
      delete from public.invoices where id = v_invoice_id;
      raise exception 'mixed_currency_not_allowed';
    end if;
    insert into public.invoice_lines (
      firm_id, invoice_id, expense_id, description, quantity_hours, unit_price, line_total
    ) values (
      p_firm_id, v_invoice_id, v_ex.id,
      coalesce(v_ex.vendor || ': ', '') || v_ex.description,
      1, v_ex.amount, v_ex.amount
    ) returning id into v_line_id;
    update public.expenses set invoice_line_id = v_line_id, updated_at = now() where id = v_ex.id;
    v_subtotal := v_subtotal + v_ex.amount;
  end loop;

  if v_subtotal = 0 then
    delete from public.invoices where id = v_invoice_id;
    raise exception 'no_eligible_unbilled_items';
  end if;

  update public.invoices
  set subtotal = v_subtotal, total = v_subtotal, updated_at = now()
  where id = v_invoice_id;

  perform public.log_audit_event(p_firm_id, 'invoice.draft_created', 'invoice', v_invoice_id, '{"source":"unbilled"}'::jsonb);
  return v_invoice_id;
end;
$$;

grant execute on function public.create_time_entry(uuid, uuid, int, text, text, date, boolean, char) to authenticated;
grant execute on function public.create_expense(uuid, uuid, text, numeric, date, text, uuid, boolean, char) to authenticated;
grant execute on function public.create_cashbook_entry(uuid, public.cashbook_entry_kind, numeric, text, date, uuid, text, char) to authenticated;
grant execute on function public.normalize_currency_code(text) to authenticated;