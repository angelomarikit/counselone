-- Client review (Dec 2026): manual invoices, draft VAT, retainer rollover months

alter table public.retainer_agreements
  add column if not exists rollover_months int not null default 0
  check (rollover_months >= 0 and rollover_months <= 36);

create or replace function public.create_draft_invoice_manual(
  p_firm_id uuid,
  p_matter_id uuid,
  p_currency char(3),
  p_lines jsonb,
  p_vat_included boolean default false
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
  v_vat_status text;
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

  select coalesce(bp.vat_status::text, 'non_vat') into v_vat_status
  from public.firm_bir_profiles bp where bp.firm_id = p_firm_id;

  if coalesce(p_vat_included, false) and v_vat_status = 'vat' then
    v_tax := round(v_subtotal * 0.12, 2);
  end if;

  insert into public.invoices (
    firm_id, matter_id, client_contact_id, status, currency,
    subtotal, tax_amount, total, created_by
  ) values (
    p_firm_id, p_matter_id, v_matter.client_contact_id, 'draft', upper(trim(p_currency)),
    v_subtotal, v_tax, v_subtotal + v_tax, auth.uid()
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

  perform public.log_audit_event(p_firm_id, 'invoice.draft_created', 'invoice', v_invoice_id, '{"source":"manual"}'::jsonb);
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
  v_vat_status text;
  v_tax numeric(18, 2);
begin
  if not public.has_permission(p_firm_id, 'billing.create') then raise exception 'missing_billing_create'; end if;
  select * into v_inv from public.invoices where id = p_invoice_id and firm_id = p_firm_id for update;
  if v_inv.status <> 'draft' then raise exception 'invoice_not_draft'; end if;

  select coalesce(bp.vat_status::text, 'non_vat') into v_vat_status
  from public.firm_bir_profiles bp where bp.firm_id = p_firm_id;

  v_tax := case when coalesce(p_vat_included, false) and v_vat_status = 'vat'
    then round(v_inv.subtotal * 0.12, 2) else 0 end;

  update public.invoices
  set tax_amount = v_tax, total = v_inv.subtotal + v_tax, updated_at = now()
  where id = p_invoice_id;
end;
$$;

create or replace function public.create_retainer_agreement(
  p_firm_id uuid,
  p_matter_id uuid,
  p_title text,
  p_included_hours numeric,
  p_fee_amount numeric default null,
  p_start_date date default current_date,
  p_end_date date default null,
  p_rollover_hours numeric default 0,
  p_rollover_months int default 0
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_currency char(3);
  v_id uuid;
begin
  if not public.has_permission(p_firm_id, 'retainer.create') then raise exception 'missing_retainer_create'; end if;
  if not public.user_can_access_matter(p_firm_id, p_matter_id) then raise exception 'matter_access_denied'; end if;
  if p_included_hours is null or p_included_hours <= 0 then raise exception 'invalid_hours'; end if;

  select default_currency into v_currency from public.firms where id = p_firm_id;

  insert into public.retainer_agreements (
    firm_id, matter_id, title, currency, fee_amount, included_hours, rollover_hours, rollover_months,
    start_date, end_date, created_by
  ) values (
    p_firm_id, p_matter_id, trim(p_title), coalesce(v_currency, 'PHP'), p_fee_amount, p_included_hours,
    coalesce(p_rollover_hours, 0), greatest(coalesce(p_rollover_months, 0), 0),
    coalesce(p_start_date, current_date), p_end_date, auth.uid()
  ) returning id into v_id;

  perform public.log_audit_event(p_firm_id, 'retainer.created', 'retainer_agreement', v_id, '{}'::jsonb);
  return v_id;
end;
$$;

grant execute on function public.create_retainer_agreement(uuid, uuid, text, numeric, numeric, date, date, numeric, int) to authenticated;

grant execute on function public.create_draft_invoice_manual(uuid, uuid, char, jsonb, boolean) to authenticated;
grant execute on function public.update_draft_invoice_vat(uuid, uuid, boolean) to authenticated;