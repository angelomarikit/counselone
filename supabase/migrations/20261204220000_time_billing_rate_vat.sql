-- Billing from time entries: rate per hour + currency are chosen at billing time,
-- and VAT is a simple tick box (12% when ticked, none when unticked).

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

  perform public.log_audit_event(p_firm_id, 'invoice.draft_created', 'invoice', v_invoice_id, '{"source":"time"}'::jsonb);
  return v_invoice_id;
end;
$$;

grant execute on function public.create_draft_invoice_priced_time(uuid, uuid, char, numeric, boolean, date) to authenticated;

-- VAT is a plain tick box now: no dependency on the firm's VAT registration setting.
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
  if v_inv.status <> 'draft' then raise exception 'invoice_not_draft'; end if;

  v_tax := case when coalesce(p_vat_included, false) then round(v_inv.subtotal * 0.12, 2) else 0 end;

  update public.invoices
  set tax_amount = v_tax, total = v_inv.subtotal + v_tax, updated_at = now()
  where id = p_invoice_id;
end;
$$;

grant execute on function public.update_draft_invoice_vat(uuid, uuid, boolean) to authenticated;
