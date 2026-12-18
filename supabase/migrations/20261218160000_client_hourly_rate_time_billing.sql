-- Client default hourly rate + billing rate resolution + selective time entry invoicing.

alter table public.contacts
  add column if not exists default_hourly_rate numeric(18, 2)
  check (default_hourly_rate is null or default_hourly_rate >= 0);

comment on column public.contacts.default_hourly_rate is 'Default billable hourly rate for this client (PHP/USD per billing_currency).';

create or replace function public.resolve_billing_rate(
  p_firm_id uuid,
  p_user_id uuid,
  p_matter_id uuid
)
returns table (rate_per_hour numeric, currency char(3))
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_client_rate numeric(18, 2);
  v_client_currency char(3);
  v_matter_currency char(3);
  v_firm_currency char(3);
begin
  select coalesce(f.default_currency, 'PHP') into v_firm_currency from public.firms f where f.id = p_firm_id;

  select c.default_hourly_rate,
         public.normalize_currency_code(coalesce(c.billing_currency, m.billing_currency, v_firm_currency)::text)
  into v_client_rate, v_client_currency
  from public.matters m
  left join public.contacts c on c.id = m.client_contact_id and c.firm_id = p_firm_id
  where m.id = p_matter_id and m.firm_id = p_firm_id;

  if v_client_rate is not null and v_client_rate > 0 then
    rate_per_hour := round(v_client_rate, 2);
    currency := v_client_currency;
    return next;
    return;
  end if;

  return query
  select br.rate_per_hour, public.normalize_currency_code(br.currency::text)
  from public.billing_rates br
  where br.firm_id = p_firm_id
    and (
      br.matter_id = p_matter_id
      or (br.matter_id is null and br.user_id = p_user_id)
      or (br.matter_id is null and br.user_id is null)
    )
  order by
    case when br.matter_id is not null then 0 when br.user_id is not null then 1 else 2 end,
    br.effective_from desc
  limit 1;
end;
$$;

drop function if exists public.create_draft_invoice_priced_time(uuid, uuid, char, numeric, boolean, date, uuid[]);

create or replace function public.create_draft_invoice_priced_time(
  p_firm_id uuid,
  p_matter_id uuid,
  p_currency char(3),
  p_rate_per_hour numeric,
  p_vat_included boolean default false,
  p_due_date date default null,
  p_expense_ids uuid[] default null,
  p_time_entry_ids uuid[] default null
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
  v_tax numeric(18, 2) := 0;
  v_te record;
  v_ex record;
  v_line_id uuid;
  v_line_total numeric(18, 2);
  v_hours numeric(18, 4);
  v_rate numeric(18, 2);
  v_found int;
  v_time_count int := 0;
begin
  if v_user is null then raise exception 'not_authenticated'; end if;
  if not public.has_permission(p_firm_id, 'billing.create') then raise exception 'missing_billing_create'; end if;
  if not public.user_can_access_matter(p_firm_id, p_matter_id) then raise exception 'matter_access_denied'; end if;

  v_currency := public.normalize_currency_code(p_currency::text);

  if p_expense_ids is not null and cardinality(p_expense_ids) > 0 then
    select count(*)::int into v_found
    from public.expenses ex
    where ex.id = any(p_expense_ids)
      and ex.firm_id = p_firm_id
      and ex.matter_id = p_matter_id
      and ex.billable
      and ex.status = 'approved'
      and ex.invoice_line_id is null
      and ex.currency = v_currency;
    if v_found <> cardinality(p_expense_ids) then raise exception 'invalid_expense_selection'; end if;
  end if;

  if p_time_entry_ids is not null and cardinality(p_time_entry_ids) > 0 then
    if p_rate_per_hour is null or p_rate_per_hour <= 0 then raise exception 'invalid_rate'; end if;
    v_rate := round(p_rate_per_hour, 2);
    select count(*)::int into v_found
    from public.time_entries te
    where te.id = any(p_time_entry_ids)
      and te.firm_id = p_firm_id
      and te.matter_id = p_matter_id
      and te.billable
      and te.invoice_line_id is null;
    if v_found <> cardinality(p_time_entry_ids) then raise exception 'invalid_time_entry_selection'; end if;
    v_time_count := v_found;
  elsif p_time_entry_ids is null then
    if p_rate_per_hour is null or p_rate_per_hour <= 0 then raise exception 'invalid_rate'; end if;
    v_rate := round(p_rate_per_hour, 2);
  else
    v_rate := coalesce(nullif(round(p_rate_per_hour, 2), 0), 1);
  end if;

  select m.client_contact_id into v_client_contact_id
  from public.matters m
  where m.id = p_matter_id and m.firm_id = p_firm_id;

  insert into public.invoices (firm_id, matter_id, client_contact_id, status, currency, due_date, created_by)
  values (p_firm_id, p_matter_id, v_client_contact_id, 'draft', v_currency, p_due_date, v_user)
  returning id into v_invoice_id;

  for v_te in
    select te.*
    from public.time_entries te
    where te.firm_id = p_firm_id
      and te.matter_id = p_matter_id
      and te.billable
      and te.invoice_line_id is null
      and (
        (p_time_entry_ids is not null and te.id = any(p_time_entry_ids))
        or (p_time_entry_ids is null)
      )
    order by te.entry_date, te.created_at
    for update
  loop
    v_hours := round(v_te.duration_minutes::numeric / 60, 4);
    v_line_total := round(v_hours * v_rate, 2);
    insert into public.invoice_lines (
      firm_id, invoice_id, time_entry_id, description, quantity_hours, unit_price, line_total
    ) values (
      p_firm_id, v_invoice_id, v_te.id,
      coalesce(v_te.description, v_te.activity, 'Professional services'),
      v_hours, v_rate, v_line_total
    ) returning id into v_line_id;
    update public.time_entries
    set invoice_line_id = v_line_id,
        rate_per_hour = v_rate,
        currency = v_currency,
        amount = v_line_total,
        updated_at = now()
    where id = v_te.id;
    v_subtotal := v_subtotal + v_line_total;
  end loop;

  for v_ex in
    select ex.*
    from public.expenses ex
    where ex.firm_id = p_firm_id
      and ex.matter_id = p_matter_id
      and ex.billable
      and ex.status = 'approved'
      and ex.invoice_line_id is null
      and ex.currency = v_currency
      and (p_expense_ids is null or ex.id = any(p_expense_ids))
    order by ex.expense_date, ex.created_at
    for update
  loop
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

  if coalesce(p_vat_included, false) then
    v_tax := round(v_subtotal * 0.12, 2);
  end if;

  update public.invoices
  set subtotal = v_subtotal, tax_amount = v_tax, total = v_subtotal + v_tax, updated_at = now()
  where id = v_invoice_id;

  perform public.log_audit_event(
    p_firm_id, 'billing_statement.prepared', 'invoice', v_invoice_id,
    jsonb_build_object(
      'source', 'time',
      'expense_count', case when p_expense_ids is null then null else cardinality(p_expense_ids) end,
      'time_entry_count', case when p_time_entry_ids is null then null else cardinality(p_time_entry_ids) end
    )
  );
  return v_invoice_id;
end;
$$;

grant execute on function public.create_draft_invoice_priced_time(uuid, uuid, char, numeric, boolean, date, uuid[], uuid[]) to authenticated;
grant execute on function public.resolve_billing_rate(uuid, uuid, uuid) to authenticated;