-- Client invoice issue → outbox email; invoice document RPC; finance reporting helpers

alter type public.notification_kind add value if not exists 'client_invoice_issued';

alter table public.firm_billing_notification_settings
  add column if not exists auto_notify_on_issue boolean not null default true;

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
  if not found then
    raise exception 'invoice_not_found';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id,
    'description', l.description,
    'quantity_hours', l.quantity_hours,
    'unit_price', l.unit_price,
    'line_total', l.line_total,
    'sort_order', l.sort_order
  ) order by l.sort_order, l.id), '[]'::jsonb) into v_lines
  from public.invoice_lines l
  where l.invoice_id = p_invoice_id and l.firm_id = p_firm_id;

  select jsonb_build_object(
    'id', c.id,
    'display_name', c.display_name,
    'email', c.email,
    'address', coalesce(c.address_line, '')
  ) into v_client
  from public.contacts c
  where c.id = v_inv.client_contact_id;

  select jsonb_build_object(
    'id', m.id,
    'reference_number', m.reference_number,
    'title', m.title
  ) into v_matter
  from public.matters m
  where m.id = v_inv.matter_id;

  select jsonb_build_object(
    'id', f.id,
    'name', f.name,
    'legal_name', f.legal_name,
    'registration_number', f.registration_number,
    'logo_url', f.logo_url,
    'default_currency', f.default_currency
  ) into v_firm
  from public.firms f
  where f.id = p_firm_id;

  select coalesce(
    (select jsonb_build_object(
      'tin', bp.tin,
      'registered_name', bp.registered_name,
      'registered_address', bp.registered_address,
      'vat_status', bp.vat_status::text
    ) from public.firm_bir_profiles bp where bp.firm_id = p_firm_id),
    jsonb_build_object(
      'tin', (select registration_number from public.firms where id = p_firm_id),
      'registered_name', (select coalesce(legal_name, name) from public.firms where id = p_firm_id),
      'registered_address', '',
      'vat_status', 'non_vat'
    )
  ) into v_bir;

  return jsonb_build_object(
    'invoice', jsonb_build_object(
      'id', v_inv.id,
      'status', v_inv.status,
      'invoice_number', v_inv.invoice_number,
      'currency', v_inv.currency,
      'subtotal', v_inv.subtotal,
      'tax_amount', v_inv.tax_amount,
      'total', v_inv.total,
      'amount_paid', v_inv.amount_paid,
      'issue_date', v_inv.issue_date,
      'due_date', v_inv.due_date,
      'notes', v_inv.notes
    ),
    'lines', v_lines,
    'client', v_client,
    'matter', v_matter,
    'firm', v_firm,
    'bir', v_bir
  );
end;
$$;

create or replace function public.firm_notify_client_invoice_issued(p_firm_id uuid, p_invoice_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv public.invoices%rowtype;
  v_settings public.firm_billing_notification_settings%rowtype;
  v_client_email text;
  v_client_name text;
  v_firm_name text;
  v_vars jsonb;
  v_subj text;
  v_body text;
  v_key text;
  v_email_id uuid;
begin
  if not public.has_permission(p_firm_id, 'billing.issue') then
    raise exception 'missing_permission';
  end if;

  select * into v_inv from public.invoices where id = p_invoice_id and firm_id = p_firm_id;
  if not found then
    raise exception 'invoice_not_found';
  end if;

  select * into v_settings from public.firm_billing_notification_settings where firm_id = p_firm_id;
  if found and not coalesce(v_settings.auto_notify_on_issue, true) then
    return jsonb_build_object('skipped', true, 'reason', 'auto_notify_disabled');
  end if;

  select c.email, c.display_name into v_client_email, v_client_name
  from public.contacts c where c.id = v_inv.client_contact_id;

  select name into v_firm_name from public.firms where id = p_firm_id;

  v_key := format('client_issued:%s', p_invoice_id);

  perform public.queue_notification_delivery(
    p_firm_id,
    'client_invoice_issued',
    'in_app',
    null,
    format('Invoice issued — %s', coalesce(v_inv.invoice_number, 'Invoice')),
    format(
      'Invoice %s issued to %s. Total %s %s, due %s.',
      coalesce(v_inv.invoice_number, v_inv.id::text),
      coalesce(v_client_name, 'client'),
      v_inv.currency,
      to_char(v_inv.total, 'FM999,999,990.00'),
      coalesce(v_inv.due_date::text, '—')
    ),
    'invoice',
    p_invoice_id,
    v_key || ':in_app',
    jsonb_build_object('invoice_number', v_inv.invoice_number, 'total', v_inv.total)
  );

  if v_client_email is null then
    return jsonb_build_object('skipped_email', true, 'reason', 'no_client_email');
  end if;

  v_vars := jsonb_build_object(
    'client_name', coalesce(v_client_name, 'Client'),
    'invoice_number', coalesce(v_inv.invoice_number, ''),
    'firm_name', coalesce(v_firm_name, 'Firm'),
    'currency', v_inv.currency,
    'total', to_char(v_inv.total, 'FM999,999,990.00'),
    'due_date', coalesce(v_inv.due_date::text, '')
  );

  select t.subject, t.body into v_subj, v_body
  from public.resolve_email_template('client_invoice_issued', p_firm_id, v_vars) t;

  v_subj := coalesce(v_subj, format('Invoice %s from %s', coalesce(v_inv.invoice_number, ''), coalesce(v_firm_name, '')));
  v_body := coalesce(v_body, format(
    E'Dear %s,\n\nPlease find your invoice %s for %s %s, due %s.\n\n%s',
    coalesce(v_client_name, 'Client'),
    coalesce(v_inv.invoice_number, ''),
    v_inv.currency,
    to_char(v_inv.total, 'FM999,999,990.00'),
    coalesce(v_inv.due_date::text, '—'),
    coalesce(v_firm_name, '')
  ));

  select public.queue_notification_delivery(
    p_firm_id,
    'client_invoice_issued',
    'email',
    v_client_email,
    v_subj,
    v_body,
    'invoice',
    p_invoice_id,
    v_key || ':email',
    jsonb_build_object(
      'to', v_client_email,
      'invoice_id', p_invoice_id,
      'template_key', 'client_invoice_issued'
    )
  ) into v_email_id;

  return jsonb_build_object('queued_email', v_email_id is not null, 'delivery_id', v_email_id);
end;
$$;

create or replace function public.issue_invoice(
  p_firm_id uuid,
  p_invoice_id uuid,
  p_due_date date default null,
  p_notify_client boolean default true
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
      due_date = coalesce(p_due_date, current_date + 30),
      updated_at = now()
  where id = p_invoice_id;

  perform public.log_audit_event(p_firm_id, 'invoice.issued', 'invoice', p_invoice_id, jsonb_build_object('invoice_number', v_num));

  if coalesce(p_notify_client, true) then
    v_notify := public.firm_notify_client_invoice_issued(p_firm_id, p_invoice_id);
  end if;

  return jsonb_build_object('invoice_number', v_num, 'notification', v_notify);
end;
$$;

create or replace function public.get_firm_client_fund_ledger(
  p_firm_id uuid,
  p_limit int default 100
)
returns table (
  id uuid,
  account_name text,
  client_name text,
  matter_ref text,
  entry_type public.fund_ledger_entry_type,
  amount numeric,
  currency char(3),
  entry_date date,
  description text,
  reference text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.has_active_firm_membership(p_firm_id) or not public.has_permission(p_firm_id, 'trust.read') then
    raise exception 'missing_permission';
  end if;

  return query
  select
    fle.id,
    cfa.label as account_name,
    coalesce(c.display_name, '—') as client_name,
    coalesce(m.reference_number, '—') as matter_ref,
    fle.entry_type,
    fle.amount,
    cfa.currency,
    fle.entry_date,
    coalesce(fle.description, '') as description,
    coalesce(fle.reference, '') as reference
  from public.fund_ledger_entries fle
  join public.client_fund_accounts cfa on cfa.id = fle.client_fund_account_id
  left join public.contacts c on c.id = cfa.client_contact_id
  left join public.matters m on m.id = cfa.matter_id
  where cfa.firm_id = p_firm_id
  order by fle.entry_date desc, fle.created_at desc
  limit greatest(coalesce(p_limit, 100), 1);
end;
$$;

create or replace function public.get_firm_unbilled_billing_summary(p_firm_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_time_cnt int;
  v_exp_cnt int;
  v_time_amt numeric;
  v_exp_amt numeric;
begin
  if not public.has_permission(p_firm_id, 'billing.read') then
    raise exception 'missing_permission';
  end if;

  select count(*)::int, coalesce(sum(amount), 0)
  into v_time_cnt, v_time_amt
  from public.time_entries t
  where t.firm_id = p_firm_id and t.billable and t.invoice_line_id is null;

  select count(*)::int, coalesce(sum(amount), 0)
  into v_exp_cnt, v_exp_amt
  from public.expenses e
  where e.firm_id = p_firm_id and e.billable and e.status = 'approved' and e.invoice_line_id is null;

  return jsonb_build_object(
    'unbilled_time_count', v_time_cnt,
    'unbilled_time_amount', v_time_amt,
    'unbilled_expense_count', v_exp_cnt,
    'unbilled_expense_amount', v_exp_amt
  );
end;
$$;

grant execute on function public.get_firm_invoice_document(uuid, uuid) to authenticated;
grant execute on function public.firm_notify_client_invoice_issued(uuid, uuid) to authenticated;
grant execute on function public.get_firm_client_fund_ledger(uuid, int) to authenticated;
grant execute on function public.get_firm_unbilled_billing_summary(uuid) to authenticated;
grant execute on function public.issue_invoice(uuid, uuid, date, boolean) to authenticated;