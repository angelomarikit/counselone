-- Expose line linkage on invoice documents so UI can show minutes + rate/hr for time rows.

create or replace function public.get_firm_invoice_document(p_firm_id uuid, p_invoice_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_inv public.invoices%rowtype;
  v_lines jsonb;
  v_client jsonb;
  v_matter jsonb;
  v_firm jsonb;
  v_bir jsonb;
begin
  if not public.has_active_firm_membership(p_firm_id) or not public.has_permission(p_firm_id, 'billing.read') then
    raise exception 'missing_permission';
  end if;
  if not public.user_can_access_invoice(p_firm_id, p_invoice_id) then
    raise exception 'invoice_access_denied';
  end if;

  select * into v_inv from public.invoices where id = p_invoice_id and firm_id = p_firm_id;
  if not found then raise exception 'invoice_not_found'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id, 'description', l.description, 'quantity_hours', l.quantity_hours,
    'unit_price', l.unit_price, 'line_total', l.line_total, 'sort_order', l.sort_order,
    'time_entry_id', l.time_entry_id, 'expense_id', l.expense_id
  ) order by l.sort_order, l.id), '[]'::jsonb) into v_lines
  from public.invoice_lines l
  where l.invoice_id = p_invoice_id and l.firm_id = p_firm_id;

  if v_inv.client_contact_id is not null then
    select jsonb_build_object(
      'id', c.id, 'display_name', c.display_name, 'email', c.email,
      'address', coalesce(c.address_line, '')
    ) into v_client from public.contacts c where c.id = v_inv.client_contact_id;
  end if;

  if v_inv.matter_id is not null then
    select jsonb_build_object(
      'id', m.id, 'reference_number', m.reference_number, 'title', m.title
    ) into v_matter from public.matters m where m.id = v_inv.matter_id;
  end if;

  select jsonb_build_object(
    'id', f.id, 'name', f.name, 'legal_name', f.legal_name,
    'registration_number', f.registration_number, 'logo_url', f.logo_url,
    'default_currency', coalesce(f.default_currency, 'PHP')
  ) into v_firm from public.firms f where f.id = p_firm_id;

  select coalesce(
    (select jsonb_build_object(
      'tin', coalesce(nullif(trim(bp.tin), ''), ''),
      'registered_name', coalesce(nullif(trim(bp.registered_name), ''), coalesce(f.legal_name, f.name, '')),
      'registered_address', coalesce(nullif(trim(bp.registered_address), ''), ''),
      'vat_status', coalesce(bp.vat_status::text, 'non_vat')
    ) from public.firms f
    left join public.firm_bir_profiles bp on bp.firm_id = f.id where f.id = p_firm_id),
    jsonb_build_object('tin', '', 'registered_name', 'Firm', 'registered_address', '', 'vat_status', 'non_vat')
  ) into v_bir;

  return jsonb_build_object(
    'invoice', jsonb_build_object(
      'id', v_inv.id,
      'status', v_inv.status,
      'invoice_number', v_inv.invoice_number,
      'billing_statement_number', v_inv.billing_statement_number,
      'billing_statement_issued_at', v_inv.billing_statement_issued_at,
      'statement_paid_at', v_inv.statement_paid_at,
      'currency', v_inv.currency,
      'subtotal', v_inv.subtotal,
      'tax_amount', v_inv.tax_amount,
      'total', v_inv.total,
      'amount_paid', v_inv.amount_paid,
      'issue_date', v_inv.issue_date,
      'due_date', v_inv.due_date,
      'notes', v_inv.notes,
      'billing_fx_quote_currency', v_inv.billing_fx_quote_currency,
      'billing_fx_rate', v_inv.billing_fx_rate,
      'billing_fx_locked_on', v_inv.billing_fx_locked_on
    ),
    'lines', v_lines,
    'client', v_client,
    'matter', v_matter,
    'firm', v_firm,
    'bir', v_bir
  );
end;
$$;