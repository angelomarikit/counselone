-- Firm client billing: live BIR profile + tax summary; richer billing overview KPIs

create type public.firm_vat_status as enum ('vat', 'non_vat', 'zero_rated');

create table if not exists public.firm_bir_profiles (
  firm_id uuid primary key references public.firms (id) on delete cascade,
  registered_name text not null default '',
  trade_name text not null default '',
  tin text not null default '',
  branch_code text not null default '000',
  rdo text not null default '',
  vat_status public.firm_vat_status not null default 'non_vat',
  registered_address text not null default '',
  invoice_series_prefix text not null default 'INV',
  invoice_next_number int not null default 1 check (invoice_next_number >= 1),
  percentage_tax_rate numeric(6, 3) not null default 3.0 check (percentage_tax_rate >= 0 and percentage_tax_rate <= 100),
  compliance_notes text,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id)
);

create trigger firm_bir_profiles_set_updated_at
before update on public.firm_bir_profiles
for each row execute function public.set_updated_at();

alter table public.firm_bir_profiles enable row level security;

create policy firm_bir_profiles_read on public.firm_bir_profiles
for select to authenticated
using (public.has_active_firm_membership(firm_id) and public.has_permission(firm_id, 'settings.read'));

create policy firm_bir_profiles_write on public.firm_bir_profiles
for all to authenticated
using (public.has_active_firm_membership(firm_id) and public.has_permission(firm_id, 'settings.update'))
with check (public.has_active_firm_membership(firm_id) and public.has_permission(firm_id, 'settings.update'));

create or replace function public.get_firm_bir_profile(p_firm_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_row public.firm_bir_profiles%rowtype;
  v_firm public.firms%rowtype;
begin
  if not public.has_active_firm_membership(p_firm_id) or not public.has_permission(p_firm_id, 'settings.read') then
    raise exception 'missing_permission';
  end if;

  select * into v_firm from public.firms where id = p_firm_id;
  if not found then
    raise exception 'firm_not_found';
  end if;

  select * into v_row from public.firm_bir_profiles where firm_id = p_firm_id;
  if not found then
    return jsonb_build_object(
      'firm_id', p_firm_id,
      'registered_name', coalesce(v_firm.legal_name, v_firm.name, ''),
      'trade_name', coalesce(v_firm.name, ''),
      'tin', coalesce(v_firm.registration_number, ''),
      'branch_code', '000',
      'rdo', '',
      'vat_status', 'non_vat',
      'registered_address', '',
      'invoice_series_prefix', 'INV',
      'invoice_next_number', 1,
      'percentage_tax_rate', 3.0,
      'compliance_notes', null,
      'is_seeded', true
    );
  end if;

  return jsonb_build_object(
    'firm_id', v_row.firm_id,
    'registered_name', v_row.registered_name,
    'trade_name', v_row.trade_name,
    'tin', v_row.tin,
    'branch_code', v_row.branch_code,
    'rdo', v_row.rdo,
    'vat_status', v_row.vat_status::text,
    'registered_address', v_row.registered_address,
    'invoice_series_prefix', v_row.invoice_series_prefix,
    'invoice_next_number', v_row.invoice_next_number,
    'percentage_tax_rate', v_row.percentage_tax_rate,
    'compliance_notes', v_row.compliance_notes,
    'is_seeded', false
  );
end;
$$;

create or replace function public.upsert_firm_bir_profile(
  p_firm_id uuid,
  p_registered_name text,
  p_trade_name text default '',
  p_tin text default '',
  p_branch_code text default '000',
  p_rdo text default '',
  p_vat_status public.firm_vat_status default 'non_vat',
  p_registered_address text default '',
  p_invoice_series_prefix text default 'INV',
  p_invoice_next_number int default 1,
  p_percentage_tax_rate numeric default 3.0,
  p_compliance_notes text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_active_firm_membership(p_firm_id) or not public.has_permission(p_firm_id, 'settings.update') then
    raise exception 'missing_permission';
  end if;

  insert into public.firm_bir_profiles (
    firm_id, registered_name, trade_name, tin, branch_code, rdo, vat_status,
    registered_address, invoice_series_prefix, invoice_next_number, percentage_tax_rate,
    compliance_notes, updated_by
  ) values (
    p_firm_id,
    trim(p_registered_name),
    coalesce(trim(p_trade_name), ''),
    coalesce(trim(p_tin), ''),
    coalesce(nullif(trim(p_branch_code), ''), '000'),
    coalesce(trim(p_rdo), ''),
    coalesce(p_vat_status, 'non_vat'::public.firm_vat_status),
    coalesce(trim(p_registered_address), ''),
    coalesce(nullif(trim(p_invoice_series_prefix), ''), 'INV'),
    greatest(coalesce(p_invoice_next_number, 1), 1),
    coalesce(p_percentage_tax_rate, 3.0),
    nullif(trim(p_compliance_notes), ''),
    auth.uid()
  )
  on conflict (firm_id) do update set
    registered_name = excluded.registered_name,
    trade_name = excluded.trade_name,
    tin = excluded.tin,
    branch_code = excluded.branch_code,
    rdo = excluded.rdo,
    vat_status = excluded.vat_status,
    registered_address = excluded.registered_address,
    invoice_series_prefix = excluded.invoice_series_prefix,
    invoice_next_number = excluded.invoice_next_number,
    percentage_tax_rate = excluded.percentage_tax_rate,
    compliance_notes = excluded.compliance_notes,
    updated_by = auth.uid();
end;
$$;

create or replace function public.get_firm_bir_tax_summary(p_firm_id uuid, p_currency char(3) default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_currency char(3);
  v_gross numeric := 0;
  v_vatable numeric := 0;
  v_exempt numeric := 0;
  v_output_vat numeric := 0;
  v_pct_rate numeric := 3.0;
  v_vat_status text := 'non_vat';
begin
  if not public.has_active_firm_membership(p_firm_id) or not public.has_permission(p_firm_id, 'billing.read') then
    raise exception 'missing_permission';
  end if;

  select coalesce(nullif(upper(trim(p_currency)), ''), default_currency) into v_currency
  from public.firms where id = p_firm_id;

  select coalesce(bp.percentage_tax_rate, 3.0), coalesce(bp.vat_status::text, 'non_vat')
  into v_pct_rate, v_vat_status
  from public.firm_bir_profiles bp
  where bp.firm_id = p_firm_id;

  select coalesce(sum(i.total), 0), coalesce(sum(i.tax_amount), 0)
  into v_gross, v_output_vat
  from public.invoices i
  where i.firm_id = p_firm_id
    and i.currency = v_currency
    and i.status in ('issued', 'partially_paid', 'paid');

  if v_vat_status = 'vat' then
    v_vatable := v_gross - v_output_vat;
    v_exempt := 0;
  else
    v_vatable := 0;
    v_exempt := v_gross;
  end if;

  return jsonb_build_object(
    'currency', v_currency,
    'gross_invoiced', v_gross,
    'vatable_sales', v_vatable,
    'vat_exempt_sales', v_exempt,
    'zero_rated_sales', 0,
    'output_vat', v_output_vat,
    'eligible_input_vat', 0,
    'estimated_net_vat', greatest(v_output_vat, 0),
    'estimated_percentage_tax', round(v_exempt * v_pct_rate / 100.0, 2),
    'vat_status', v_vat_status,
    'percentage_tax_rate', v_pct_rate
  );
end;
$$;

create or replace function public.get_firm_receivables_summary(p_firm_id uuid, p_currency char(3) default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_currency char(3);
  v_outstanding numeric := 0;
  v_overdue numeric := 0;
  v_current numeric := 0;
  v_balances jsonb := '[]'::jsonb;
begin
  if not public.has_active_firm_membership(p_firm_id) or not public.has_permission(p_firm_id, 'billing.read') then
    raise exception 'missing_permission';
  end if;

  select coalesce(nullif(upper(trim(p_currency)), ''), default_currency) into v_currency
  from public.firms where id = p_firm_id;

  select coalesce(sum(greatest(i.total - i.amount_paid, 0)), 0) into v_outstanding
  from public.invoices i
  where i.firm_id = p_firm_id and i.currency = v_currency and i.status in ('issued', 'partially_paid');

  select coalesce(sum(greatest(i.total - i.amount_paid, 0)), 0) into v_overdue
  from public.invoices i
  where i.firm_id = p_firm_id
    and i.currency = v_currency
    and i.status in ('issued', 'partially_paid')
    and i.due_date is not null
    and i.due_date < current_date;

  v_current := greatest(v_outstanding - v_overdue, 0);

  select coalesce(jsonb_agg(row order by sort_amt desc), '[]'::jsonb) into v_balances
  from (
    select jsonb_build_object(
      'id', i.id,
      'client', coalesce(c.display_name, '—'),
      'matter', coalesce(m.reference_number || ' · ' || m.title, '—'),
      'balance', greatest(i.total - i.amount_paid, 0),
      'oldest', coalesce(i.due_date::text, i.issue_date::text, i.created_at::date::text)
    ) as row,
    greatest(i.total - i.amount_paid, 0) as sort_amt
    from public.invoices i
    left join public.contacts c on c.id = i.client_contact_id
    left join public.matters m on m.id = i.matter_id
    where i.firm_id = p_firm_id
      and i.currency = v_currency
      and i.status in ('issued', 'partially_paid')
      and greatest(i.total - i.amount_paid, 0) > 0
    order by sort_amt desc
    limit 50
  ) s;

  return jsonb_build_object(
    'currency', v_currency,
    'outstanding', v_outstanding,
    'overdue', v_overdue,
    'current', v_current,
    'client_balances', v_balances
  );
end;
$$;

-- Patch billing overview KPIs (retainer fee totals + estimated tax)
create or replace function public.get_firm_billing_overview(
  p_firm_id uuid,
  p_currency char(3) default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_currency char(3);
  v_invoiced numeric := 0;
  v_collections numeric := 0;
  v_outstanding numeric := 0;
  v_overdue numeric := 0;
  v_unbilled numeric := 0;
  v_expenses numeric := 0;
  v_retainers numeric := 0;
  v_est_tax numeric := 0;
  v_pct_rate numeric := 3.0;
  v_vat_status text := 'non_vat';
  v_gross numeric := 0;
  v_tax numeric := 0;
  v_monthly jsonb := '[]'::jsonb;
  v_aging jsonb := '[]'::jsonb;
  v_recent jsonb := '[]'::jsonb;
  v_has_activity boolean := false;
begin
  if not public.has_active_firm_membership(p_firm_id) then
    raise exception 'not_a_member';
  end if;
  if not public.has_permission(p_firm_id, 'billing.read') then
    raise exception 'missing_permission';
  end if;

  select coalesce(nullif(upper(trim(p_currency)), ''), default_currency) into v_currency
  from public.firms where id = p_firm_id;

  select coalesce(bp.percentage_tax_rate, 3.0), coalesce(bp.vat_status::text, 'non_vat')
  into v_pct_rate, v_vat_status
  from public.firm_bir_profiles bp
  where bp.firm_id = p_firm_id;

  select coalesce(sum(i.total), 0) into v_invoiced
  from public.invoices i
  where i.firm_id = p_firm_id
    and i.currency = v_currency
    and i.status in ('issued', 'partially_paid', 'paid');

  select coalesce(sum(i.amount_paid), 0) into v_collections
  from public.invoices i
  where i.firm_id = p_firm_id and i.currency = v_currency;

  select coalesce(sum(greatest(i.total - i.amount_paid, 0)), 0) into v_outstanding
  from public.invoices i
  where i.firm_id = p_firm_id
    and i.currency = v_currency
    and i.status in ('issued', 'partially_paid');

  select coalesce(sum(greatest(i.total - i.amount_paid, 0)), 0) into v_overdue
  from public.invoices i
  where i.firm_id = p_firm_id
    and i.currency = v_currency
    and i.status in ('issued', 'partially_paid')
    and i.due_date is not null
    and i.due_date < current_date;

  select coalesce(sum(t.amount), 0) into v_unbilled
  from public.time_entries t
  where t.firm_id = p_firm_id
    and t.currency = v_currency
    and t.billable
    and t.invoice_line_id is null;

  select coalesce(sum(e.amount), 0) into v_expenses
  from public.expenses e
  where e.firm_id = p_firm_id
    and e.currency = v_currency
    and e.status = 'approved';

  select coalesce(sum(coalesce(r.fee_amount, 0)), 0) into v_retainers
  from public.retainer_agreements r
  where r.firm_id = p_firm_id
    and r.currency = v_currency
    and r.status = 'active';

  select coalesce(sum(i.total), 0), coalesce(sum(i.tax_amount), 0)
  into v_gross, v_tax
  from public.invoices i
  where i.firm_id = p_firm_id
    and i.currency = v_currency
    and i.status in ('issued', 'partially_paid', 'paid');

  if v_vat_status = 'vat' then
    v_est_tax := greatest(v_tax, 0);
  else
    v_est_tax := round(v_gross * v_pct_rate / 100.0, 2);
  end if;

  v_has_activity := (v_invoiced > 0 or v_collections > 0 or v_unbilled > 0 or v_expenses > 0 or v_retainers > 0);

  select coalesce(jsonb_agg(row order by row->>'month'), '[]'::jsonb) into v_monthly
  from (
    select jsonb_build_object(
      'month', to_char(mo, 'Mon'),
      'revenue', coalesce(rev, 0),
      'collections', coalesce(col, 0)
    ) as row
    from (
      select generate_series(
        date_trunc('month', now()) - interval '5 months',
        date_trunc('month', now()),
        interval '1 month'
      ) as mo
    ) months
    left join lateral (
      select sum(i.total) as rev
      from public.invoices i
      where i.firm_id = p_firm_id
        and i.currency = v_currency
        and i.status in ('issued', 'partially_paid', 'paid')
        and date_trunc('month', coalesce(i.issue_date, i.created_at::date)) = months.mo
    ) inv on true
    left join lateral (
      select sum(pa.amount) as col
      from public.payment_allocations pa
      join public.payments p on p.id = pa.payment_id
      join public.invoices i on i.id = pa.invoice_id
      where i.firm_id = p_firm_id
        and i.currency = v_currency
        and date_trunc('month', p.paid_on) = months.mo
    ) pay on true
  ) s;

  select coalesce(jsonb_agg(jsonb_build_object('bucket', bucket, 'amount', amount)), '[]'::jsonb) into v_aging
  from (
    select
      case
        when i.due_date is null or i.due_date >= current_date then 'Current'
        when current_date - i.due_date between 1 and 30 then '1–30 days'
        when current_date - i.due_date between 31 and 60 then '31–60 days'
        when current_date - i.due_date between 61 and 90 then '61–90 days'
        else '90+ days'
      end as bucket,
      sum(greatest(i.total - i.amount_paid, 0)) as amount
    from public.invoices i
    where i.firm_id = p_firm_id
      and i.currency = v_currency
      and i.status in ('issued', 'partially_paid')
    group by 1
  ) a;

  select coalesce(jsonb_agg(entry order by sort_on desc), '[]'::jsonb) into v_recent
  from (
    select
      jsonb_build_object(
        'id', x.id,
        'date', x.dt::text,
        'type', x.typ,
        'ref', x.ref,
        'client', x.client_name,
        'amount', x.amt
      ) as entry,
      x.dt as sort_on
    from (
      select
        p.id::text as id,
        p.paid_on as dt,
        'Collection'::text as typ,
        coalesce(p.reference, p.id::text) as ref,
        coalesce(c.display_name, '—') as client_name,
        pa.amount as amt
      from public.payment_allocations pa
      join public.payments p on p.id = pa.payment_id
      join public.invoices i on i.id = pa.invoice_id
      left join public.contacts c on c.id = i.client_contact_id
      where i.firm_id = p_firm_id and i.currency = v_currency
      union all
      select
        i.id::text,
        coalesce(i.issue_date, i.created_at::date),
        'Invoice issued',
        coalesce(i.invoice_number, i.id::text),
        coalesce(c.display_name, '—'),
        i.total
      from public.invoices i
      left join public.contacts c on c.id = i.client_contact_id
      where i.firm_id = p_firm_id
        and i.currency = v_currency
        and i.status in ('issued', 'partially_paid', 'paid')
    ) x
    order by x.dt desc
    limit 12
  ) ordered;

  return jsonb_build_object(
    'currency', v_currency,
    'has_activity', v_has_activity,
    'kpis', jsonb_build_object(
      'total_invoiced', v_invoiced,
      'total_collections', v_collections,
      'outstanding', v_outstanding,
      'overdue', v_overdue,
      'unbilled_fees', v_unbilled,
      'total_expenses', v_expenses,
      'retainer_balances', v_retainers,
      'estimated_tax', v_est_tax
    ),
    'revenue_vs_collections', v_monthly,
    'ar_aging', v_aging,
    'recent_transactions', v_recent
  );
end;
$$;

grant execute on function public.get_firm_bir_profile(uuid) to authenticated;
grant execute on function public.upsert_firm_bir_profile(uuid, text, text, text, text, text, public.firm_vat_status, text, text, int, numeric, text) to authenticated;
grant execute on function public.get_firm_bir_tax_summary(uuid, char) to authenticated;
grant execute on function public.get_firm_receivables_summary(uuid, char) to authenticated;