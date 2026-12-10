create or replace function public.preview_client_invoice_email(p_firm_id uuid, p_invoice_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_inv public.invoices%rowtype;
  v_firm_name text;
  v_client_name text;
  v_vars jsonb;
  v_subj text;
  v_body text;
begin
  if not public.has_permission(p_firm_id, 'billing.issue') then
    raise exception 'missing_permission';
  end if;

  select * into v_inv from public.invoices where id = p_invoice_id and firm_id = p_firm_id;
  if not found then raise exception 'invoice_not_found'; end if;

  select name into v_firm_name from public.firms where id = p_firm_id;
  select coalesce(c.display_name, 'Client') into v_client_name
  from public.contacts c
  where c.id = v_inv.client_contact_id;

  v_vars := jsonb_build_object(
    'client_name', v_client_name,
    'invoice_number', coalesce(v_inv.invoice_number, '(assigned on send)'),
    'firm_name', coalesce(v_firm_name, 'Firm'),
    'currency', v_inv.currency,
    'total', to_char(v_inv.total, 'FM999,999,990.00'),
    'due_date', coalesce(v_inv.due_date::text, '')
  );

  select t.subject, t.body into v_subj, v_body
  from public.resolve_email_template('client_invoice_issued', p_firm_id, v_vars) t;

  v_subj := coalesce(
    v_subj,
    format('Invoice %s from %s', coalesce(v_inv.invoice_number, ''), coalesce(v_firm_name, ''))
  );
  v_body := coalesce(v_body, format(
    E'Dear %s,\n\nThank you for your payment. Please find your invoice %s for %s %s.\n\n%s',
    v_client_name,
    coalesce(v_inv.invoice_number, ''),
    v_inv.currency,
    to_char(v_inv.total, 'FM999,999,990.00'),
    coalesce(v_firm_name, '')
  ));

  return jsonb_build_object(
    'subject', v_subj,
    'body_text', v_body,
    'invoice_number', v_inv.invoice_number
  );
end;
$$;

grant execute on function public.preview_client_invoice_email(uuid, uuid) to authenticated;