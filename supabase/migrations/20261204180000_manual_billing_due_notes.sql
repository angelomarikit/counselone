-- Manual / fixed-fee billing: due date + notes on manual drafts, preserved on issue.

drop function if exists public.create_draft_invoice_manual(uuid, uuid, char, jsonb, boolean);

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
    p_firm_id, p_matter_id, v_matter.client_contact_id, 'draft', upper(trim(p_currency)),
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

  perform public.log_audit_event(p_firm_id, 'invoice.draft_created', 'invoice', v_invoice_id, '{"source":"manual"}'::jsonb);
  return v_invoice_id;
end;
$$;

grant execute on function public.create_draft_invoice_manual(uuid, uuid, char, jsonb, boolean, date, text) to authenticated;

-- Keep a due date set on the draft when issuing.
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
begin
  if not public.has_permission(p_firm_id, 'billing.issue') then raise exception 'missing_billing_issue'; end if;
  if not public.user_can_access_invoice(p_firm_id, p_invoice_id) then raise exception 'invoice_access_denied'; end if;

  select * into v_inv from public.invoices where id = p_invoice_id and firm_id = p_firm_id for update;
  if v_inv.status <> 'draft' then raise exception 'invoice_not_draft'; end if;

  v_num := public.next_invoice_number(p_firm_id);

  update public.invoices
  set status = 'issued',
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

grant execute on function public.issue_invoice(uuid, uuid, date, boolean, uuid[]) to authenticated;
