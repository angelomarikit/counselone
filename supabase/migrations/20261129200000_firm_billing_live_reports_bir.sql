-- Firm billing: live financial reports, BIR calendar/readiness, WHT register, unbilled by matter

-- ---------------------------------------------------------------------------
-- Withholding tax register (Form 2307 tracking — manual certificates)
-- ---------------------------------------------------------------------------

create table if not exists public.firm_withholding_tax_entries (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  client_contact_id uuid references public.contacts (id) on delete set null,
  payment_id uuid references public.payments (id) on delete set null,
  certificate_number text,
  atc_code text not null default 'WI010',
  income_payment numeric(18, 2) not null check (income_payment >= 0),
  tax_withheld numeric(18, 2) not null default 0 check (tax_withheld >= 0),
  period_start date,
  period_end date,
  notes text,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

create index if not exists firm_wht_entries_firm_idx on public.firm_withholding_tax_entries (firm_id, created_at desc);

alter table public.firm_withholding_tax_entries enable row level security;

create policy firm_wht_entries_select on public.firm_withholding_tax_entries for select to authenticated
  using (public.has_active_firm_membership(firm_id) and public.has_permission(firm_id, 'billing.read'));

create policy firm_wht_entries_insert on public.firm_withholding_tax_entries for insert to authenticated
  with check (public.has_active_firm_membership(firm_id) and public.has_permission(firm_id, 'billing.record_payment'));

create policy firm_wht_entries_update on public.firm_withholding_tax_entries for update to authenticated
  using (public.has_active_firm_membership(firm_id) and public.has_permission(firm_id, 'billing.record_payment'));

create or replace function public.get_firm_withholding_tax_register(p_firm_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_rows jsonb;
  v_total_income numeric;
  v_total_withheld numeric;
begin
  if not public.has_permission(p_firm_id, 'billing.read') then raise exception 'missing_permission'; end if;

  select
    coalesce(sum(income_payment), 0),
    coalesce(sum(tax_withheld), 0)
  into v_total_income, v_total_withheld
  from public.firm_withholding_tax_entries e
  where e.firm_id = p_firm_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id,
    'client', coalesce(c.display_name, '—'),
    'certificate_number', coalesce(e.certificate_number, '—'),
    'atc_code', e.atc_code,
    'income_payment', e.income_payment,
    'tax_withheld', e.tax_withheld,
    'period_start', e.period_start,
    'period_end', e.period_end,
    'notes', coalesce(e.notes, '')
  ) order by e.created_at desc), '[]'::jsonb)
  into v_rows
  from public.firm_withholding_tax_entries e
  left join public.contacts c on c.id = e.client_contact_id
  where e.firm_id = p_firm_id;

  return jsonb_build_object(
    'rows', v_rows,
    'total_income_payment', v_total_income,
    'total_tax_withheld', v_total_withheld
  );
end;
$$;

create or replace function public.upsert_firm_withholding_tax_entry(
  p_firm_id uuid,
  p_id uuid default null,
  p_client_contact_id uuid default null,
  p_payment_id uuid default null,
  p_certificate_number text default null,
  p_atc_code text default 'WI010',
  p_income_payment numeric default 0,
  p_tax_withheld numeric default 0,
  p_period_start date default null,
  p_period_end date default null,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not public.has_permission(p_firm_id, 'billing.record_payment') then raise exception 'missing_permission'; end if;
  if coalesce(p_income_payment, 0) < 0 then raise exception 'invalid_amount'; end if;

  if p_id is not null then
    update public.firm_withholding_tax_entries set
      client_contact_id = p_client_contact_id,
      payment_id = p_payment_id,
      certificate_number = nullif(trim(p_certificate_number), ''),
      atc_code = coalesce(nullif(trim(p_atc_code), ''), 'WI010'),
      income_payment = coalesce(p_income_payment, 0),
      tax_withheld = coalesce(p_tax_withheld, 0),
      period_start = p_period_start,
      period_end = p_period_end,
      notes = nullif(trim(p_notes), '')
    where id = p_id and firm_id = p_firm_id
    returning id into v_id;
    if v_id is null then raise exception 'not_found'; end if;
    return v_id;
  end if;

  insert into public.firm_withholding_tax_entries (
    firm_id, client_contact_id, payment_id, certificate_number, atc_code,
    income_payment, tax_withheld, period_start, period_end, notes, created_by
  ) values (
    p_firm_id, p_client_contact_id, p_payment_id, nullif(trim(p_certificate_number), ''),
    coalesce(nullif(trim(p_atc_code), ''), 'WI010'),
    coalesce(p_income_payment, 0), coalesce(p_tax_withheld, 0),
    p_period_start, p_period_end, nullif(trim(p_notes), ''), auth.uid()
  )
  returning id into v_id;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Report RPCs
-- ---------------------------------------------------------------------------

create or replace function public.get_firm_revenue_by_matter(p_firm_id uuid, p_currency char(3) default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_currency char(3);
  v_rows jsonb;
begin
  if not public.has_permission(p_firm_id, 'billing.read') then raise exception 'missing_permission'; end if;
  select coalesce(nullif(upper(trim(p_currency)), ''), default_currency) into v_currency from public.firms where id = p_firm_id;

  select coalesce(jsonb_agg(jsonb_build_object('matter', matter_label, 'revenue', revenue) order by revenue desc), '[]'::jsonb)
  into v_rows
  from (
    select coalesce(m.reference_number || ' · ' || m.title, '—') as matter_label, sum(i.total) as revenue
    from public.invoices i
    join public.matters m on m.id = i.matter_id
    where i.firm_id = p_firm_id and i.currency = v_currency
      and i.status in ('issued', 'partially_paid', 'paid')
    group by 1
  ) s;

  return jsonb_build_object('currency', v_currency, 'rows', v_rows);
end;
$$;

create or replace function public.get_firm_revenue_by_lawyer(p_firm_id uuid, p_currency char(3) default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_currency char(3);
  v_rows jsonb;
begin
  if not public.has_permission(p_firm_id, 'billing.read') then raise exception 'missing_permission'; end if;
  select coalesce(nullif(upper(trim(p_currency)), ''), default_currency) into v_currency from public.firms where id = p_firm_id;

  select coalesce(jsonb_agg(jsonb_build_object('lawyer', lawyer_name, 'revenue', revenue) order by revenue desc), '[]'::jsonb)
  into v_rows
  from (
    select coalesce(pr.full_name, pr.email, '—') as lawyer_name, sum(il.line_total) as revenue
    from public.invoice_lines il
    join public.invoices i on i.id = il.invoice_id
    left join public.time_entries te on te.id = il.time_entry_id
    left join public.profiles pr on pr.id = te.user_id
    where il.firm_id = p_firm_id and i.currency = v_currency
      and i.status in ('issued', 'partially_paid', 'paid')
    group by 1
  ) s;

  return jsonb_build_object('currency', v_currency, 'rows', coalesce(v_rows, '[]'::jsonb));
end;
$$;

create or replace function public.get_firm_retainer_balance_report(p_firm_id uuid, p_currency char(3) default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_currency char(3);
  v_rows jsonb;
begin
  if not public.has_permission(p_firm_id, 'trust.read') then raise exception 'missing_permission'; end if;
  select coalesce(nullif(upper(trim(p_currency)), ''), default_currency) into v_currency from public.firms where id = p_firm_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'title', r.title,
    'matter', coalesce(m.reference_number, '—'),
    'status', r.status::text,
    'fee_amount', r.fee_amount,
    'hours_remaining', greatest(r.included_hours + r.rollover_hours - r.hours_used, 0),
    'hours_used', r.hours_used
  ) order by r.title), '[]'::jsonb)
  into v_rows
  from public.retainer_agreements r
  join public.matters m on m.id = r.matter_id
  where r.firm_id = p_firm_id and r.currency = v_currency;

  return jsonb_build_object('currency', v_currency, 'rows', v_rows);
end;
$$;

create or replace function public.get_firm_trust_fund_report(p_firm_id uuid, p_currency char(3) default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_currency char(3);
  v_rows jsonb;
  v_total numeric;
begin
  if not public.has_permission(p_firm_id, 'trust.read') then raise exception 'missing_permission'; end if;
  select coalesce(nullif(upper(trim(p_currency)), ''), default_currency) into v_currency from public.firms where id = p_firm_id;

  select coalesce(sum(cfa.balance), 0) into v_total
  from public.client_fund_accounts cfa
  where cfa.firm_id = p_firm_id and cfa.currency = v_currency;

  select coalesce(jsonb_agg(jsonb_build_object(
    'account', cfa.label,
    'client', coalesce(c.display_name, '—'),
    'matter', coalesce(m.reference_number, '—'),
    'balance', cfa.balance
  ) order by cfa.balance desc), '[]'::jsonb)
  into v_rows
  from public.client_fund_accounts cfa
  left join public.contacts c on c.id = cfa.client_contact_id
  left join public.matters m on m.id = cfa.matter_id
  where cfa.firm_id = p_firm_id and cfa.currency = v_currency;

  return jsonb_build_object('currency', v_currency, 'total_balance', v_total, 'rows', v_rows);
end;
$$;

create or replace function public.get_firm_cash_receipts_journal(p_firm_id uuid, p_currency char(3) default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_currency char(3);
  v_rows jsonb;
begin
  if not public.has_permission(p_firm_id, 'billing.read') then raise exception 'missing_permission'; end if;
  select coalesce(nullif(upper(trim(p_currency)), ''), default_currency) into v_currency from public.firms where id = p_firm_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'date', s.paid_on,
    'reference', s.reference,
    'method', s.method,
    'client', s.client_name,
    'invoice', s.invoice_number,
    'amount', s.amount
  ) order by s.paid_on desc), '[]'::jsonb)
  into v_rows
  from (
    select
      p.paid_on,
      coalesce(p.reference, p.id::text) as reference,
      p.method,
      coalesce(c.display_name, '—') as client_name,
      coalesce(i.invoice_number, '—') as invoice_number,
      p.amount
    from public.payments p
    left join public.payment_allocations pa on pa.payment_id = p.id
    left join public.invoices i on i.id = pa.invoice_id
    left join public.contacts c on c.id = i.client_contact_id
    where p.firm_id = p_firm_id and p.currency = v_currency
      and p.paid_on >= (current_date - interval '12 months')
    order by p.paid_on desc, p.created_at desc
    limit 500
  ) s;

  return jsonb_build_object('currency', v_currency, 'rows', coalesce(v_rows, '[]'::jsonb));
end;
$$;

create or replace function public.get_firm_cash_disbursements_journal(p_firm_id uuid, p_currency char(3) default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_currency char(3);
  v_rows jsonb;
begin
  if not public.has_permission(p_firm_id, 'expense.read') then raise exception 'missing_permission'; end if;
  select coalesce(nullif(upper(trim(p_currency)), ''), default_currency) into v_currency from public.firms where id = p_firm_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'date', cb.entry_date,
    'kind', cb.kind::text,
    'description', cb.description,
    'reference', coalesce(cb.reference, '—'),
    'amount', cb.amount
  ) order by cb.entry_date desc, cb.created_at desc), '[]'::jsonb)
  into v_rows
  from public.cashbook_entries cb
  where cb.firm_id = p_firm_id and cb.currency = v_currency and cb.kind = 'disbursement'
    and cb.entry_date >= (current_date - interval '12 months');

  return jsonb_build_object('currency', v_currency, 'rows', coalesce(v_rows, '[]'::jsonb));
end;
$$;

create or replace function public.get_firm_financial_audit_trail(p_firm_id uuid, p_limit int default 200)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_rows jsonb;
begin
  if not public.has_permission(p_firm_id, 'billing.read') then raise exception 'missing_permission'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'at', ae.created_at,
    'action', ae.action,
    'entity_type', ae.entity_type,
    'entity_id', ae.entity_id,
    'actor', coalesce(pr.full_name, pr.email, '—')
  ) order by ae.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select *
    from public.audit_events ae
    where ae.firm_id = p_firm_id
      and ae.action ~ '^(invoice|payment|expense|cashbook|fund_ledger|retainer|trust)\.'
    order by ae.created_at desc
    limit greatest(coalesce(p_limit, 200), 1)
  ) ae
  left join public.profiles pr on pr.id = ae.actor_id;

  return jsonb_build_object('rows', coalesce(v_rows, '[]'::jsonb));
end;
$$;

create or replace function public.get_firm_payment_reconciliation_summary(p_firm_id uuid, p_currency char(3) default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_currency char(3);
  v_total_received numeric;
  v_total_allocated numeric;
  v_unallocated numeric;
  v_payment_count int;
  v_open_count int;
begin
  if not public.has_permission(p_firm_id, 'billing.read') then raise exception 'missing_permission'; end if;
  select coalesce(nullif(upper(trim(p_currency)), ''), default_currency) into v_currency from public.firms where id = p_firm_id;

  select count(*)::int, coalesce(sum(p.amount), 0)
  into v_payment_count, v_total_received
  from public.payments p
  where p.firm_id = p_firm_id and p.currency = v_currency;

  select coalesce(sum(pa.amount), 0) into v_total_allocated
  from public.payment_allocations pa
  join public.payments p on p.id = pa.payment_id
  where pa.firm_id = p_firm_id and p.currency = v_currency;

  v_unallocated := greatest(v_total_received - v_total_allocated, 0);

  select count(*)::int into v_open_count
  from public.payments p
  where p.firm_id = p_firm_id and p.currency = v_currency
    and p.amount > coalesce((
      select sum(pa.amount) from public.payment_allocations pa where pa.payment_id = p.id
    ), 0) + 0.009;

  return jsonb_build_object(
    'currency', v_currency,
    'payment_count', v_payment_count,
    'total_received', v_total_received,
    'total_allocated', v_total_allocated,
    'unallocated', v_unallocated,
    'payments_with_variance', v_open_count
  );
end;
$$;

create or replace function public.get_firm_unbilled_by_matter(p_firm_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_rows jsonb;
begin
  if not public.has_permission(p_firm_id, 'billing.read') then raise exception 'missing_permission'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'matter_id', matter_id,
    'matter', matter_label,
    'time_count', time_count,
    'time_amount', time_amount,
    'expense_count', expense_count,
    'expense_amount', expense_amount
  ) order by (time_amount + expense_amount) desc), '[]'::jsonb)
  into v_rows
  from (
    select
      m.id as matter_id,
      m.reference_number || ' · ' || m.title as matter_label,
      (select count(*)::int from public.time_entries t where t.matter_id = m.id and t.firm_id = p_firm_id and t.billable and t.invoice_line_id is null) as time_count,
      (select coalesce(sum(t.amount), 0) from public.time_entries t where t.matter_id = m.id and t.firm_id = p_firm_id and t.billable and t.invoice_line_id is null) as time_amount,
      (select count(*)::int from public.expenses e where e.matter_id = m.id and e.firm_id = p_firm_id and e.billable and e.status = 'approved' and e.invoice_line_id is null) as expense_count,
      (select coalesce(sum(e.amount), 0) from public.expenses e where e.matter_id = m.id and e.firm_id = p_firm_id and e.billable and e.status = 'approved' and e.invoice_line_id is null) as expense_amount
    from public.matters m
    where m.firm_id = p_firm_id
  ) x
  where time_count > 0 or expense_count > 0;

  return jsonb_build_object('rows', coalesce(v_rows, '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------------
-- BIR compliance helpers (working papers — not e-filing)
-- ---------------------------------------------------------------------------

create or replace function public.get_firm_bir_compliance_calendar(p_firm_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_vat text := 'non_vat';
  v_rows jsonb := '[]'::jsonb;
  v_q_end date;
  v_deadline date;
  v_form text;
begin
  if not public.has_permission(p_firm_id, 'billing.read') then raise exception 'missing_permission'; end if;

  select coalesce(bp.vat_status::text, 'non_vat') into v_vat
  from public.firm_bir_profiles bp where bp.firm_id = p_firm_id;
  if v_vat is null then v_vat := 'non_vat'; end if;

  v_q_end := date_trunc('quarter', current_date)::date + interval '3 months' - interval '1 day';
  v_deadline := (date_trunc('month', v_q_end) + interval '1 month' + interval '9 days')::date;
  v_form := case when v_vat = 'vat' then 'BIR Form 2550Q (Quarterly VAT Return)' else 'BIR Form 2551Q (Quarterly Percentage Tax Return)' end;

  v_rows := jsonb_build_array(
    jsonb_build_object(
      'date', v_deadline::text,
      'obligation', v_form,
      'status', case when v_deadline >= current_date then 'pending' else 'due' end
    ),
    jsonb_build_object(
      'date', (date_trunc('month', current_date) + interval '1 month' + interval '9 days')::date::text,
      'obligation', 'Expanded withholding tax remittance (1601-EQ)',
      'status', 'pending'
    ),
    jsonb_build_object(
      'date', current_date::text,
      'obligation', 'Sales register / invoice series review',
      'status', 'review quarterly'
    )
  );

  return jsonb_build_object('rows', v_rows);
end;
$$;

create or replace function public.get_firm_bir_compliance_readiness(p_firm_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_bp public.firm_bir_profiles%rowtype;
  v_profile_ok boolean := false;
  v_issued int := 0;
  v_rows jsonb;
begin
  if not public.has_permission(p_firm_id, 'billing.read') then raise exception 'missing_permission'; end if;

  select * into v_bp from public.firm_bir_profiles where firm_id = p_firm_id;
  v_profile_ok := found
    and length(trim(coalesce(v_bp.tin, ''))) > 0
    and length(trim(coalesce(v_bp.registered_name, ''))) > 0
    and length(trim(coalesce(v_bp.rdo, ''))) > 0;

  select count(*)::int into v_issued
  from public.invoices i
  where i.firm_id = p_firm_id and i.status in ('issued', 'partially_paid', 'paid');

  v_rows := jsonb_build_array(
    jsonb_build_object('area', 'BIR registration profile', 'status', case when v_profile_ok then 'Complete' else 'Incomplete — save official profile' end),
    jsonb_build_object('area', 'Live invoice register', 'status', case when v_issued > 0 then format('Active (%s issued)', v_issued) else 'Ready — no issued invoices yet' end),
    jsonb_build_object('area', 'Invoice numbering series', 'status', case when found then 'Configured' else 'Default series (INV-YYYY-####)' end),
    jsonb_build_object('area', 'Withholding tax register', 'status', 'Manual 2307 entries supported'),
    jsonb_build_object('area', 'Official BIR e-filing', 'status', 'Not enabled — accountant filing required'),
    jsonb_build_object('area', 'BIR-accredited CAS / e-invoice', 'status', 'Not started')
  );

  return jsonb_build_object('rows', v_rows);
end;
$$;

create or replace function public.get_firm_bir_form_working_papers(p_firm_id uuid, p_currency char(3) default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_tax jsonb;
  v_vat text;
  v_forms jsonb;
begin
  if not public.has_permission(p_firm_id, 'billing.read') then raise exception 'missing_permission'; end if;

  v_tax := public.get_firm_bir_tax_summary(p_firm_id, p_currency);
  select coalesce(bp.vat_status::text, 'non_vat') into v_vat from public.firm_bir_profiles bp where bp.firm_id = p_firm_id;

  v_forms := jsonb_build_array(
    jsonb_build_object(
      'form', 'BIR Form 2550Q — Quarterly VAT Return',
      'applicable', v_vat = 'vat',
      'lines', jsonb_build_array(
        jsonb_build_object('label', 'VATable sales', 'value', v_tax->>'vatable_sales'),
        jsonb_build_object('label', 'Output VAT', 'value', v_tax->>'output_vat'),
        jsonb_build_object('label', 'Eligible input VAT', 'value', v_tax->>'eligible_input_vat'),
        jsonb_build_object('label', 'Estimated net VAT', 'value', v_tax->>'estimated_net_vat')
      )
    ),
    jsonb_build_object(
      'form', 'BIR Form 2551Q — Quarterly Percentage Tax Return',
      'applicable', v_vat <> 'vat',
      'lines', jsonb_build_array(
        jsonb_build_object('label', 'Gross receipts', 'value', v_tax->>'gross_invoiced'),
        jsonb_build_object('label', 'Estimated percentage tax', 'value', v_tax->>'estimated_percentage_tax'),
        jsonb_build_object('label', 'Rate applied', 'value', v_tax->>'percentage_tax_rate')
      )
    ),
    jsonb_build_object(
      'form', 'BIR Form 2307 — Certificate of Creditable Tax Withheld',
      'applicable', true,
      'lines', jsonb_build_array(
        jsonb_build_object('label', 'Use Finance → Payments → WHT register', 'value', 'Manual certificates')
      )
    ),
    jsonb_build_object(
      'form', 'BIR Form 1601-EQ — Quarterly Expanded Withholding Tax',
      'applicable', true,
      'lines', jsonb_build_array(
        jsonb_build_object('label', 'Total tax withheld (register)', 'value', (
          select coalesce(sum(tax_withheld), 0)::text from public.firm_withholding_tax_entries where firm_id = p_firm_id
        ))
      )
    )
  );

  return jsonb_build_object('currency', v_tax->>'currency', 'forms', v_forms);
end;
$$;

grant select on public.firm_withholding_tax_entries to authenticated;
grant execute on function public.get_firm_withholding_tax_register(uuid) to authenticated;
grant execute on function public.upsert_firm_withholding_tax_entry(uuid, uuid, uuid, uuid, text, text, numeric, numeric, date, date, text) to authenticated;
grant execute on function public.get_firm_revenue_by_matter(uuid, char) to authenticated;
grant execute on function public.get_firm_revenue_by_lawyer(uuid, char) to authenticated;
grant execute on function public.get_firm_retainer_balance_report(uuid, char) to authenticated;
grant execute on function public.get_firm_trust_fund_report(uuid, char) to authenticated;
grant execute on function public.get_firm_cash_receipts_journal(uuid, char) to authenticated;
grant execute on function public.get_firm_cash_disbursements_journal(uuid, char) to authenticated;
grant execute on function public.get_firm_financial_audit_trail(uuid, int) to authenticated;
grant execute on function public.get_firm_payment_reconciliation_summary(uuid, char) to authenticated;
grant execute on function public.get_firm_unbilled_by_matter(uuid) to authenticated;
grant execute on function public.get_firm_bir_compliance_calendar(uuid) to authenticated;
grant execute on function public.get_firm_bir_compliance_readiness(uuid) to authenticated;
grant execute on function public.get_firm_bir_form_working_papers(uuid, char) to authenticated;