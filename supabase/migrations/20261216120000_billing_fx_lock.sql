-- Lock FX display rate on billing issue so client-facing PHP equivalent does not change later.

alter table public.invoices
  add column if not exists billing_fx_quote_currency char(3),
  add column if not exists billing_fx_rate numeric(18, 6),
  add column if not exists billing_fx_locked_on date;

alter table public.invoices
  drop constraint if exists invoices_billing_fx_rate_positive;

alter table public.invoices
  add constraint invoices_billing_fx_rate_positive
  check (billing_fx_rate is null or billing_fx_rate > 0);

comment on column public.invoices.billing_fx_quote_currency is 'Firm reference currency at issue (e.g. PHP) for client display.';
comment on column public.invoices.billing_fx_rate is 'Multiply invoice currency amounts by this rate to show quote currency (locked at issue).';
comment on column public.invoices.billing_fx_locked_on is 'Date the FX rate was locked (billing issue date).';

drop function if exists public.issue_billing_statement(uuid, uuid, date, boolean, uuid[]);

create or replace function public.issue_billing_statement(
  p_firm_id uuid,
  p_invoice_id uuid,
  p_due_date date default null,
  p_notify_client boolean default true,
  p_recipient_contact_ids uuid[] default null,
  p_billing_fx_quote_currency char(3) default null,
  p_billing_fx_rate numeric default null,
  p_billing_fx_locked_on date default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv public.invoices%rowtype;
  v_bs_num text;
  v_notify jsonb := '{}'::jsonb;
  v_quote char(3);
  v_rate numeric(18, 6);
  v_locked date;
  v_issue_date date;
begin
  if not public.has_permission(p_firm_id, 'billing.issue') then raise exception 'missing_billing_issue'; end if;
  if not public.user_can_access_invoice(p_firm_id, p_invoice_id) then raise exception 'invoice_access_denied'; end if;

  select * into v_inv from public.invoices where id = p_invoice_id and firm_id = p_firm_id for update;
  if not found then raise exception 'invoice_not_found'; end if;
  if v_inv.status <> 'draft' then raise exception 'billing_statement_not_draft'; end if;
  if v_inv.billing_statement_number is not null then raise exception 'billing_statement_already_issued'; end if;

  v_bs_num := public.next_billing_statement_number(p_firm_id);
  v_issue_date := coalesce(p_billing_fx_locked_on, current_date);
  v_locked := v_issue_date;
  v_quote := nullif(trim(coalesce(p_billing_fx_quote_currency::text, '')), '');
  v_rate := p_billing_fx_rate;

  if v_quote is not null then
    v_quote := public.normalize_currency_code(v_quote::text);
  end if;

  if v_quote is not null and public.normalize_currency_code(v_inv.currency::text) = v_quote then
    v_quote := null;
    v_rate := null;
    v_locked := null;
  elsif v_rate is null or v_rate <= 0 then
    v_quote := null;
    v_rate := null;
    v_locked := null;
  end if;

  update public.invoices
  set status = 'pending_payment',
      billing_statement_number = v_bs_num,
      billing_statement_issued_at = v_issue_date,
      due_date = coalesce(p_due_date, v_inv.due_date, current_date + 30),
      amount_paid = 0,
      billing_fx_quote_currency = v_quote,
      billing_fx_rate = v_rate,
      billing_fx_locked_on = v_locked,
      updated_at = now()
  where id = p_invoice_id;

  perform public.log_audit_event(
    p_firm_id, 'billing_statement.issued', 'invoice', p_invoice_id,
    jsonb_build_object(
      'billing_statement_number', v_bs_num,
      'billing_fx_quote_currency', v_quote,
      'billing_fx_rate', v_rate,
      'billing_fx_locked_on', v_locked
    )
  );

  if coalesce(p_notify_client, true) then
    v_notify := public.firm_notify_client_billing_statement_issued(p_firm_id, p_invoice_id, p_recipient_contact_ids);
  end if;

  return jsonb_build_object(
    'billing_statement_number', v_bs_num,
    'status', 'pending_payment',
    'notification', v_notify,
    'billing_fx_quote_currency', v_quote,
    'billing_fx_rate', v_rate,
    'billing_fx_locked_on', v_locked
  );
end;
$$;

grant execute on function public.issue_billing_statement(
  uuid, uuid, date, boolean, uuid[], char, numeric, date
) to authenticated;

drop function if exists public.ensure_billing_statement_number(uuid, uuid);

create or replace function public.ensure_billing_statement_number(
  p_firm_id uuid,
  p_invoice_id uuid,
  p_billing_fx_quote_currency char(3) default null,
  p_billing_fx_rate numeric default null,
  p_billing_fx_locked_on date default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv public.invoices%rowtype;
  v_bs text;
  v_quote char(3);
  v_rate numeric(18, 6);
  v_locked date;
begin
  if not public.has_active_firm_membership(p_firm_id) then raise exception 'not_a_member'; end if;
  if not public.has_permission(p_firm_id, 'billing.issue') then raise exception 'missing_permission'; end if;
  if not public.user_can_access_invoice(p_firm_id, p_invoice_id) then raise exception 'invoice_access_denied'; end if;

  select * into v_inv from public.invoices where id = p_invoice_id and firm_id = p_firm_id for update;
  if not found then raise exception 'invoice_not_found'; end if;

  if v_inv.billing_statement_number is not null then
    return jsonb_build_object('billing_statement_number', v_inv.billing_statement_number, 'status', v_inv.status);
  end if;

  if v_inv.invoice_number is not null and coalesce(v_inv.amount_paid, 0) <= 0 then
    return public.retrofit_legacy_billing_statement(p_firm_id, p_invoice_id);
  end if;

  if v_inv.status = 'draft' then raise exception 'billing_statement_not_draft'; end if;
  if v_inv.status not in ('pending_payment', 'pending') then raise exception 'billing_statement_cannot_assign'; end if;

  v_bs := public.next_billing_statement_number(p_firm_id);
  v_locked := coalesce(p_billing_fx_locked_on, v_inv.billing_statement_issued_at, current_date);
  v_quote := nullif(trim(coalesce(p_billing_fx_quote_currency::text, '')), '');
  v_rate := p_billing_fx_rate;

  if v_quote is not null then v_quote := public.normalize_currency_code(v_quote::text); end if;

  if v_inv.billing_fx_rate is not null then
    v_quote := v_inv.billing_fx_quote_currency;
    v_rate := v_inv.billing_fx_rate;
    v_locked := coalesce(v_inv.billing_fx_locked_on, v_locked);
  elsif v_quote is not null and public.normalize_currency_code(v_inv.currency::text) = v_quote then
    v_quote := null;
    v_rate := null;
    v_locked := null;
  elsif v_rate is null or v_rate <= 0 then
    v_quote := null;
    v_rate := null;
    v_locked := null;
  end if;

  update public.invoices
  set billing_statement_number = v_bs,
      billing_statement_issued_at = coalesce(v_inv.billing_statement_issued_at, v_locked, current_date),
      billing_fx_quote_currency = coalesce(v_inv.billing_fx_quote_currency, v_quote),
      billing_fx_rate = coalesce(v_inv.billing_fx_rate, v_rate),
      billing_fx_locked_on = coalesce(v_inv.billing_fx_locked_on, v_locked),
      updated_at = now()
  where id = p_invoice_id;

  perform public.log_audit_event(
    p_firm_id, 'billing_statement.number_assigned', 'invoice', p_invoice_id,
    jsonb_build_object('billing_statement_number', v_bs)
  );

  return jsonb_build_object('billing_statement_number', v_bs, 'status', v_inv.status);
end;
$$;

grant execute on function public.ensure_billing_statement_number(uuid, uuid, char, numeric, date) to authenticated;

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
    'unit_price', l.unit_price, 'line_total', l.line_total, 'sort_order', l.sort_order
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