-- Finance Phase 2 — firm billing overview (client invoices) vs platform subscription metrics; firm-visible SaaS invoices

-- ---------------------------------------------------------------------------
-- Firm billing overview (law firm professional billing only — not platform_subscription_invoices)
-- ---------------------------------------------------------------------------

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

  v_has_activity := (v_invoiced > 0 or v_collections > 0 or v_unbilled > 0 or v_expenses > 0);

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
      'retainer_balances', 0,
      'estimated_tax', 0
    ),
    'revenue_vs_collections', v_monthly,
    'ar_aging', v_aging,
    'recent_transactions', v_recent
  );
end;
$$;

-- Firm-facing CounselOne SaaS invoices (platform_subscription_invoices scoped to tenant)
create or replace function public.get_firm_saas_invoices(
  p_firm_id uuid,
  p_limit int default 50
)
returns table (
  id uuid,
  invoice_number text,
  amount_php numeric,
  due_date date,
  status public.platform_invoice_status,
  period_label text,
  sent_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.has_active_firm_membership(p_firm_id) then
    raise exception 'not_a_member';
  end if;
  if not public.has_permission(p_firm_id, 'settings.read') then
    raise exception 'missing_permission';
  end if;

  return query
  select
    i.id,
    i.invoice_number,
    i.amount_php,
    i.due_date,
    i.status,
    i.period_label,
    i.sent_at,
    i.paid_at,
    i.created_at
  from public.platform_subscription_invoices i
  where i.firm_id = p_firm_id
    and i.status <> 'void'
  order by i.created_at desc
  limit greatest(least(coalesce(p_limit, 50), 100), 1);
end;
$$;

-- ---------------------------------------------------------------------------
-- Extend platform dashboard metrics (operator SaaS revenue only)
-- ---------------------------------------------------------------------------

create or replace function public.platform_dashboard_metrics()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_subscriptions int;
  v_sales numeric;
  v_near_due int;
  v_sales_month jsonb;
  v_sub_mix jsonb;
  v_near_list jsonb;
  v_mrr numeric := 0;
  v_outstanding numeric := 0;
  v_overdue numeric := 0;
  v_active_paid int := 0;
  v_active_trials int := 0;
  v_expiring_trials int := 0;
begin
  if not public.is_platform_admin() then
    raise exception 'platform_admin_required';
  end if;

  select count(*)::int into v_subscriptions
  from public.firm_subscription_profiles p
  where p.account_type <> 'partner'
    and p.billing_status in ('active', 'payment_pending', 'past_due');

  select coalesce(sum(amount_php), 0) into v_sales
  from public.platform_subscription_invoices
  where status = 'paid';

  select count(*)::int into v_near_due
  from public.platform_subscription_invoices i
  where i.status = 'sent'
    and i.due_date <= (current_date + 14);

  select coalesce(sum(p.monthly_amount_php), 0) into v_mrr
  from public.firm_subscription_profiles p
  where p.billing_status = 'active'
    and p.account_type not in ('partner', 'trial');

  select count(*)::int into v_active_paid
  from public.firm_subscription_profiles p
  where p.billing_status = 'active' and p.account_type not in ('partner', 'trial');

  select count(*)::int into v_active_trials
  from public.firm_subscription_profiles p
  where p.account_type = 'trial'
    and p.trial_ends_at is not null
    and p.trial_ends_at > now()
    and p.billing_status is distinct from 'active'::public.firm_billing_status;

  select count(*)::int into v_expiring_trials
  from public.firm_subscription_profiles p
  where p.account_type = 'trial'
    and p.trial_ends_at is not null
    and p.trial_ends_at > now()
    and p.trial_ends_at <= (now() + interval '7 days')
    and p.billing_status is distinct from 'active'::public.firm_billing_status;

  select coalesce(sum(amount_php), 0) into v_outstanding
  from public.platform_subscription_invoices
  where status = 'sent';

  select coalesce(sum(amount_php), 0) into v_overdue
  from public.platform_subscription_invoices
  where status = 'sent' and due_date < current_date;

  select coalesce(jsonb_agg(row order by row->>'month'), '[]'::jsonb) into v_sales_month
  from (
    select jsonb_build_object(
      'month', to_char(mo, 'YYYY-MM'),
      'amount', sum(amount_php)
    ) as row
    from (
      select
        amount_php,
        date_trunc('month', coalesce(paid_at, sent_at, created_at)) as mo
      from public.platform_subscription_invoices
      where status = 'paid'
        and coalesce(paid_at, sent_at, created_at) >= (now() - interval '6 months')
    ) inv
    group by mo
    order by mo
  ) s;

  select coalesce(jsonb_agg(jsonb_build_object('account_type', account_type, 'count', cnt)), '[]'::jsonb)
  into v_sub_mix
  from (
    select p.account_type::text as account_type, count(*)::int as cnt
    from public.firm_subscription_profiles p
    group by p.account_type
  ) m;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', i.id,
    'firm_id', i.firm_id,
    'firm_name', f.name,
    'invoice_number', i.invoice_number,
    'amount_php', i.amount_php,
    'due_date', i.due_date,
    'status', i.status
  ) order by i.due_date), '[]'::jsonb) into v_near_list
  from public.platform_subscription_invoices i
  join public.firms f on f.id = i.firm_id
  where i.status = 'sent'
    and i.due_date <= (current_date + 14)
  limit 20;

  return jsonb_build_object(
    'total_subscriptions', v_subscriptions,
    'total_sales_php', v_sales,
    'near_due_count', v_near_due,
    'sales_by_month', v_sales_month,
    'subscriptions_by_type', v_sub_mix,
    'near_due_invoices', v_near_list,
    'mrr_php', v_mrr,
    'arr_php', v_mrr * 12,
    'outstanding_php', v_outstanding,
    'overdue_php', v_overdue,
    'active_paid_subscriptions', v_active_paid,
    'active_trials', v_active_trials,
    'expiring_trials', v_expiring_trials
  );
end;
$$;

revoke all on function public.get_firm_billing_overview(uuid, char) from public;
grant execute on function public.get_firm_billing_overview(uuid, char) to authenticated;

revoke all on function public.get_firm_saas_invoices(uuid, int) from public;
grant execute on function public.get_firm_saas_invoices(uuid, int) to authenticated;