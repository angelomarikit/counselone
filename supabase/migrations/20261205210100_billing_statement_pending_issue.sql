-- Billing statement workflow: generate → pending; issue only after fully paid.
-- Requires 20261205210000_invoice_status_pending_enum.sql applied first.

update public.invoices set status = 'pending' where status = 'draft';

-- Manual / fixed-fee billing statement
create or replace function public.create_draft_invoice_manual(
  p_firm_id uuid,
  p_matter_id uuid,
  p_currency char(3),
  p_lines jsonb,
  p_vat_included boolean default false,
  p_due_date date default null,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_matter public.matters%rowtype;
  v_invoice_id uuid;
  v_subtotal numeric(18, 2) := 0;
  v_tax numeric(18, 2) := 0;
  v_line jsonb;
  v_desc text;
  v_qty numeric;
  v_unit numeric;
  v_line_total numeric;
  v_sort int := 0;
begin
  if not public.has_permission(p_firm_id, 'billing.create') then raise exception 'missing_billing_create'; end if;
  if not public.user_can_access_matter(p_firm_id, p_matter_id) then raise exception 'matter_access_denied'; end if;
  if p_lines is null or jsonb_array_length(p_lines) = 0 then raise exception 'no_lines'; end if;

  select * into v_matter from public.matters where id = p_matter_id and firm_id = p_firm_id;
  if not found then raise exception 'matter_not_found'; end if;

  for v_line in select * from jsonb_array_elements(p_lines)
  loop
    v_desc := trim(coalesce(v_line->>'description', ''));
    if v_desc = '' then raise exception 'invalid_line_description'; end if;
    v_qty := greatest(coalesce((v_line->>'quantity')::numeric, 1), 0.0001);
    v_unit := greatest(coalesce((v_line->>'unit_price')::numeric, 0), 0);
    v_line_total := round(v_qty * v_unit, 2);
    v_subtotal := v_subtotal + v_line_total;
  end loop;

  if v_subtotal <= 0 then raise exception 'invalid_total'; end if;

  if coalesce(p_vat_included, false) then
    v_tax := round(v_subtotal * 0.12, 2);
  end if;

  insert into public.invoices (
    firm_id, matter_id, client_contact_id, status, currency,
    subtotal, tax_amount, total, due_date, notes, created_by
  ) values (
    p_firm_id, p_matter_id, v_matter.client_contact_id, 'pending', upper(trim(p_currency)),
    v_subtotal, v_tax, v_subtotal + v_tax, p_due_date, nullif(trim(coalesce(p_notes, '')), ''), auth.uid()
  )
  returning id into v_invoice_id;

  for v_line in select * from jsonb_array_elements(p_lines)
  loop
    v_desc := trim(coalesce(v_line->>'description', ''));
    v_qty := greatest(coalesce((v_line->>'quantity')::numeric, 1), 0.0001);
    v_unit := greatest(coalesce((v_line->>'unit_price')::numeric, 0), 0);
    v_line_total := round(v_qty * v_unit, 2);
    v_sort := v_sort + 1;
    insert into public.invoice_lines (
      firm_id, invoice_id, description, quantity_hours, unit_price, line_total, sort_order
    ) values (
      p_firm_id, v_invoice_id, v_desc, v_qty, v_unit, v_line_total, v_sort
    );
  end loop;

  perform public.log_audit_event(p_firm_id, 'billing_statement.created', 'invoice', v_invoice_id, '{"source":"manual"}'::jsonb);
  return v_invoice_id;
end;
$$;

-- Time + expenses billing statement (priced)
create or replace function public.create_draft_invoice_priced_time(
  p_firm_id uuid,
  p_matter_id uuid,
  p_currency char(3),
  p_rate_per_hour numeric,
  p_vat_included boolean default false,
  p_due_date date default null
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
begin
  if v_user is null then raise exception 'not_authenticated'; end if;
  if not public.has_permission(p_firm_id, 'billing.create') then raise exception 'missing_billing_create'; end if;
  if not public.user_can_access_matter(p_firm_id, p_matter_id) then raise exception 'matter_access_denied'; end if;
  if p_rate_per_hour is null or p_rate_per_hour <= 0 then raise exception 'invalid_rate'; end if;

  v_currency := public.normalize_currency_code(p_currency::text);
  v_rate := round(p_rate_per_hour, 2);

  select m.client_contact_id into v_client_contact_id
  from public.matters m
  where m.id = p_matter_id and m.firm_id = p_firm_id;

  insert into public.invoices (firm_id, matter_id, client_contact_id, status, currency, due_date, created_by)
  values (p_firm_id, p_matter_id, v_client_contact_id, 'pending', v_currency, p_due_date, v_user)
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

  perform public.log_audit_event(p_firm_id, 'billing_statement.created', 'invoice', v_invoice_id, '{"source":"time"}'::jsonb);
  return v_invoice_id;
end;
$$;

create or replace function public.update_draft_invoice_vat(
  p_firm_id uuid,
  p_invoice_id uuid,
  p_vat_included boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv public.invoices%rowtype;
  v_tax numeric(18, 2);
begin
  if not public.has_permission(p_firm_id, 'billing.create') then raise exception 'missing_billing_create'; end if;
  select * into v_inv from public.invoices where id = p_invoice_id and firm_id = p_firm_id for update;
  if not found then raise exception 'invoice_not_found'; end if;
  if v_inv.status not in ('draft', 'pending') then raise exception 'invoice_not_editable'; end if;

  v_tax := case when coalesce(p_vat_included, false) then round(v_inv.subtotal * 0.12, 2) else 0 end;

  update public.invoices
  set tax_amount = v_tax, total = v_inv.subtotal + v_tax, updated_at = now()
  where id = p_invoice_id;
end;
$$;

create or replace function public.record_invoice_payment(
  p_firm_id uuid,
  p_invoice_id uuid,
  p_amount numeric,
  p_method text default 'manual',
  p_reference text default null,
  p_paid_on date default current_date
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv public.invoices%rowtype;
  v_outstanding numeric(18, 2);
  v_payment_id uuid;
  v_new_paid numeric(18, 2);
  v_status public.invoice_status;
begin
  if not public.has_permission(p_firm_id, 'billing.record_payment') then raise exception 'missing_record_payment'; end if;
  if not public.user_can_access_invoice(p_firm_id, p_invoice_id) then raise exception 'invoice_access_denied'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'invalid_amount'; end if;

  select * into v_inv from public.invoices where id = p_invoice_id and firm_id = p_firm_id for update;
  if v_inv.status not in ('pending', 'issued', 'partially_paid') then raise exception 'invoice_not_payable'; end if;

  v_outstanding := v_inv.total - v_inv.amount_paid;
  if p_amount > v_outstanding then raise exception 'payment_exceeds_outstanding'; end if;

  insert into public.payments (firm_id, amount, currency, paid_on, method, reference, created_by)
  values (p_firm_id, p_amount, v_inv.currency, coalesce(p_paid_on, current_date), coalesce(p_method, 'manual'), p_reference, auth.uid())
  returning id into v_payment_id;

  insert into public.payment_allocations (firm_id, payment_id, invoice_id, amount)
  values (p_firm_id, v_payment_id, p_invoice_id, p_amount);

  v_new_paid := v_inv.amount_paid + p_amount;

  if v_inv.status = 'pending' then
    update public.invoices
    set amount_paid = v_new_paid, updated_at = now()
    where id = p_invoice_id;
  else
    v_status := case when v_new_paid >= v_inv.total then 'paid'::public.invoice_status else 'partially_paid'::public.invoice_status end;
    update public.invoices
    set amount_paid = v_new_paid, status = v_status, updated_at = now()
    where id = p_invoice_id;
  end if;

  perform public.log_audit_event(p_firm_id, 'payment.recorded', 'invoice', p_invoice_id, jsonb_build_object('amount', p_amount));
  return v_payment_id;
end;
$$;

create or replace function public.issue_invoice(
  p_firm_id uuid,
  p_invoice_id uuid,
  p_due_date date default null,
  p_notify_client boolean default true,
  p_recipient_contact_ids uuid[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv public.invoices%rowtype;
  v_num text;
  v_notify jsonb := '{}'::jsonb;
  v_next_status public.invoice_status;
begin
  if not public.has_permission(p_firm_id, 'billing.issue') then raise exception 'missing_billing_issue'; end if;
  if not public.user_can_access_invoice(p_firm_id, p_invoice_id) then raise exception 'invoice_access_denied'; end if;

  select * into v_inv from public.invoices where id = p_invoice_id and firm_id = p_firm_id for update;
  if v_inv.status <> 'pending' then raise exception 'invoice_not_pending'; end if;

  if v_inv.amount_paid + 0.009 < v_inv.total then
    raise exception 'billing_statement_unpaid';
  end if;

  v_num := public.next_invoice_number(p_firm_id);
  v_next_status := case when v_inv.amount_paid >= v_inv.total then 'paid'::public.invoice_status else 'issued'::public.invoice_status end;

  update public.invoices
  set status = v_next_status,
      invoice_number = v_num,
      issue_date = current_date,
      due_date = coalesce(p_due_date, v_inv.due_date, current_date + 30),
      updated_at = now()
  where id = p_invoice_id;

  perform public.log_audit_event(p_firm_id, 'invoice.issued', 'invoice', p_invoice_id, jsonb_build_object('invoice_number', v_num));

  if coalesce(p_notify_client, true) then
    v_notify := public.firm_notify_client_invoice_issued(p_firm_id, p_invoice_id, p_recipient_contact_ids);
  end if;

  return jsonb_build_object('invoice_number', v_num, 'notification', v_notify);
end;
$$;

create or replace function public.firm_resend_client_invoice_notification(
  p_firm_id uuid,
  p_invoice_id uuid,
  p_recipient_contact_ids uuid[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv public.invoices%rowtype;
begin
  if not public.has_permission(p_firm_id, 'billing.issue') then
    raise exception 'missing_permission';
  end if;

  select * into v_inv from public.invoices where id = p_invoice_id and firm_id = p_firm_id;
  if not found or v_inv.status in ('draft', 'pending') then
    raise exception 'invoice_not_issued';
  end if;

  return public.firm_notify_client_invoice_issued(p_firm_id, p_invoice_id, p_recipient_contact_ids);
end;
$$;