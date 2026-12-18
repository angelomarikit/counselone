-- Expense approval visibility (expense.read on all firm practice roles) + billing expense selection + draft delete.

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code = 'expense.read'
where r.code in (
  'managing_partner', 'firm_admin', 'lawyer', 'paralegal', 'legal_secretary', 'accounting_officer'
)
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- create_draft_invoice_priced_time — optional expense id list (null = all eligible)
-- ---------------------------------------------------------------------------

drop function if exists public.create_draft_invoice_priced_time(uuid, uuid, char, numeric, boolean, date);

create or replace function public.create_draft_invoice_priced_time(
  p_firm_id uuid,
  p_matter_id uuid,
  p_currency char(3),
  p_rate_per_hour numeric,
  p_vat_included boolean default false,
  p_due_date date default null,
  p_expense_ids uuid[] default null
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
begin
  if v_user is null then raise exception 'not_authenticated'; end if;
  if not public.has_permission(p_firm_id, 'billing.create') then raise exception 'missing_billing_create'; end if;
  if not public.user_can_access_matter(p_firm_id, p_matter_id) then raise exception 'matter_access_denied'; end if;
  if p_rate_per_hour is null or p_rate_per_hour <= 0 then raise exception 'invalid_rate'; end if;

  v_currency := public.normalize_currency_code(p_currency::text);
  v_rate := round(p_rate_per_hour, 2);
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
      and (
        p_expense_ids is null
        or ex.id = any(p_expense_ids)
      )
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
      'expense_count', case when p_expense_ids is null then null else cardinality(p_expense_ids) end
    )
  );
  return v_invoice_id;
end;
$$;

grant execute on function public.create_draft_invoice_priced_time(uuid, uuid, char, numeric, boolean, date, uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- delete_draft_billing_statement — release linked time/expenses
-- ---------------------------------------------------------------------------

create or replace function public.delete_draft_billing_statement(p_firm_id uuid, p_invoice_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv public.invoices%rowtype;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not public.has_permission(p_firm_id, 'billing.create') then raise exception 'missing_billing_create'; end if;
  if not public.user_can_access_invoice(p_firm_id, p_invoice_id) then raise exception 'invoice_access_denied'; end if;

  select * into v_inv from public.invoices where id = p_invoice_id and firm_id = p_firm_id for update;
  if not found then raise exception 'invoice_not_found'; end if;
  if v_inv.status <> 'draft' then raise exception 'invoice_not_deletable'; end if;

  update public.time_entries te
  set invoice_line_id = null, updated_at = now()
  from public.invoice_lines il
  where il.invoice_id = p_invoice_id
    and il.firm_id = p_firm_id
    and te.invoice_line_id = il.id;

  update public.expenses ex
  set invoice_line_id = null, updated_at = now()
  from public.invoice_lines il
  where il.invoice_id = p_invoice_id
    and il.firm_id = p_firm_id
    and ex.invoice_line_id = il.id;

  delete from public.invoice_lines where invoice_id = p_invoice_id and firm_id = p_firm_id;
  delete from public.invoices where id = p_invoice_id and firm_id = p_firm_id;

  perform public.log_audit_event(
    p_firm_id, 'billing_statement.deleted', 'invoice', p_invoice_id, '{}'::jsonb
  );
end;
$$;

grant execute on function public.delete_draft_billing_statement(uuid, uuid) to authenticated;