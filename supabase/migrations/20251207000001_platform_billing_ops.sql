-- Platform Ops — subscription invoices, dashboard metrics, operator settings

create type public.platform_invoice_status as enum ('draft', 'sent', 'paid', 'void');

create table public.platform_subscription_invoices (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  invoice_number text not null,
  amount_php numeric(12, 2) not null check (amount_php >= 0),
  currency char(3) not null default 'PHP',
  period_label text,
  due_date date not null,
  status public.platform_invoice_status not null default 'draft',
  sent_to_email text,
  sent_at timestamptz,
  paid_at timestamptz,
  operator_notes text,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  updated_at timestamptz not null default now(),
  constraint platform_subscription_invoices_number_unique unique (invoice_number)
);

create index platform_subscription_invoices_firm_idx on public.platform_subscription_invoices (firm_id);
create index platform_subscription_invoices_due_idx on public.platform_subscription_invoices (due_date, status);

create trigger platform_subscription_invoices_set_updated_at
before update on public.platform_subscription_invoices
for each row execute function public.set_updated_at();

create table public.platform_operator_settings (
  id uuid primary key default gen_random_uuid(),
  billing_entity_name text not null default 'CounselOne',
  support_email text,
  default_due_days int not null default 14 check (default_due_days between 1 and 90),
  invoice_footer_notes text,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id)
);

create trigger platform_operator_settings_set_updated_at
before update on public.platform_operator_settings
for each row execute function public.set_updated_at();

insert into public.platform_operator_settings (billing_entity_name, support_email, default_due_days)
select 'CounselOne', null, 14
where not exists (select 1 from public.platform_operator_settings limit 1);

-- ---------------------------------------------------------------------------
-- RLS — platform admin only (metadata, no firm matter content)
-- ---------------------------------------------------------------------------

alter table public.platform_subscription_invoices enable row level security;
alter table public.platform_operator_settings enable row level security;

create policy platform_invoices_select on public.platform_subscription_invoices
  for select to authenticated
  using (public.is_profile_active() and public.is_platform_admin());

create policy platform_operator_settings_select on public.platform_operator_settings
  for select to authenticated
  using (public.is_profile_active() and public.is_platform_admin());

-- ---------------------------------------------------------------------------
-- Invoice number
-- ---------------------------------------------------------------------------

create or replace function public.platform_next_invoice_number()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_year text := to_char(now(), 'YYYY');
  v_seq int;
begin
  if not public.is_platform_admin() then
    raise exception 'platform_admin_required';
  end if;
  select count(*)::int + 1 into v_seq
  from public.platform_subscription_invoices
  where extract(year from created_at) = extract(year from now());
  return 'CO-' || v_year || '-' || lpad(v_seq::text, 4, '0');
end;
$$;

-- ---------------------------------------------------------------------------
-- Dashboard metrics (charts + KPIs)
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
    'near_due_invoices', v_near_list
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Invoices CRUD (operator)
-- ---------------------------------------------------------------------------

create or replace function public.platform_list_invoices(
  p_firm_id uuid default null,
  p_status public.platform_invoice_status default null,
  p_limit int default 100
)
returns table (
  id uuid,
  firm_id uuid,
  firm_name text,
  invoice_number text,
  amount_php numeric,
  due_date date,
  status public.platform_invoice_status,
  sent_to_email text,
  sent_at timestamptz,
  paid_at timestamptz,
  period_label text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'platform_admin_required';
  end if;

  return query
  select
    i.id,
    i.firm_id,
    f.name,
    i.invoice_number,
    i.amount_php,
    i.due_date,
    i.status,
    i.sent_to_email,
    i.sent_at,
    i.paid_at,
    i.period_label,
    i.created_at
  from public.platform_subscription_invoices i
  join public.firms f on f.id = i.firm_id
  where (p_firm_id is null or i.firm_id = p_firm_id)
    and (p_status is null or i.status = p_status)
  order by i.created_at desc
  limit greatest(least(coalesce(p_limit, 100), 200), 1);
end;
$$;

create or replace function public.platform_create_invoice(
  p_firm_id uuid,
  p_amount_php numeric,
  p_due_date date,
  p_period_label text default null,
  p_operator_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_num text;
  v_default_amount numeric;
begin
  if not public.is_platform_admin() then
    raise exception 'platform_admin_required';
  end if;
  if not exists (select 1 from public.firms where id = p_firm_id) then
    raise exception 'firm_not_found';
  end if;

  v_num := public.platform_next_invoice_number();

  if p_amount_php is null or p_amount_php <= 0 then
    select coalesce(monthly_amount_php, 3499) into v_default_amount
    from public.firm_subscription_profiles where firm_id = p_firm_id;
    v_default_amount := coalesce(v_default_amount, 3499);
  end if;

  insert into public.platform_subscription_invoices (
    firm_id,
    invoice_number,
    amount_php,
    due_date,
    period_label,
    operator_notes,
    created_by
  ) values (
    p_firm_id,
    v_num,
    coalesce(nullif(p_amount_php, 0), v_default_amount),
    p_due_date,
    nullif(trim(p_period_label), ''),
    nullif(trim(p_operator_notes), ''),
    auth.uid()
  )
  returning id into v_id;

  perform public.log_audit_event(
    p_firm_id,
    'platform.invoice_created',
    'platform_subscription_invoice',
    v_id,
    jsonb_build_object('invoice_number', v_num, 'amount_php', coalesce(p_amount_php, v_default_amount))
  );

  return v_id;
end;
$$;

create or replace function public.platform_send_invoice(
  p_invoice_id uuid,
  p_sent_to_email text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_firm_id uuid;
begin
  if not public.is_platform_admin() then
    raise exception 'platform_admin_required';
  end if;

  update public.platform_subscription_invoices
  set
    status = 'sent',
    sent_to_email = nullif(trim(p_sent_to_email), ''),
    sent_at = now()
  where id = p_invoice_id
  returning firm_id into v_firm_id;

  if not found then
    raise exception 'invoice_not_found';
  end if;

  perform public.log_audit_event(
    v_firm_id,
    'platform.invoice_sent',
    'platform_subscription_invoice',
    p_invoice_id,
    jsonb_build_object('sent_to', p_sent_to_email)
  );
end;
$$;

create or replace function public.platform_mark_invoice_paid(p_invoice_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_firm_id uuid;
begin
  if not public.is_platform_admin() then
    raise exception 'platform_admin_required';
  end if;

  update public.platform_subscription_invoices
  set status = 'paid', paid_at = now()
  where id = p_invoice_id
  returning firm_id into v_firm_id;

  if not found then
    raise exception 'invoice_not_found';
  end if;

  perform public.log_audit_event(v_firm_id, 'platform.invoice_paid', 'platform_subscription_invoice', p_invoice_id, '{}'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Operator settings
-- ---------------------------------------------------------------------------

create or replace function public.platform_get_operator_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_row public.platform_operator_settings%rowtype;
begin
  if not public.is_platform_admin() then
    raise exception 'platform_admin_required';
  end if;
  select * into v_row from public.platform_operator_settings order by updated_at desc limit 1;
  if not found then
    return jsonb_build_object(
      'billing_entity_name', 'CounselOne',
      'support_email', null,
      'default_due_days', 14,
      'invoice_footer_notes', null
    );
  end if;
  return jsonb_build_object(
    'id', v_row.id,
    'billing_entity_name', v_row.billing_entity_name,
    'support_email', v_row.support_email,
    'default_due_days', v_row.default_due_days,
    'invoice_footer_notes', v_row.invoice_footer_notes
  );
end;
$$;

create or replace function public.platform_upsert_operator_settings(
  p_billing_entity_name text,
  p_support_email text default null,
  p_default_due_days int default 14,
  p_invoice_footer_notes text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not public.is_platform_admin() then
    raise exception 'platform_admin_required';
  end if;

  select id into v_id from public.platform_operator_settings order by updated_at desc limit 1;

  if v_id is null then
    insert into public.platform_operator_settings (
      billing_entity_name, support_email, default_due_days, invoice_footer_notes, updated_by
    ) values (
      nullif(trim(p_billing_entity_name), ''),
      nullif(trim(p_support_email), ''),
      coalesce(p_default_due_days, 14),
      nullif(trim(p_invoice_footer_notes), ''),
      auth.uid()
    );
  else
    update public.platform_operator_settings
    set
      billing_entity_name = coalesce(nullif(trim(p_billing_entity_name), ''), billing_entity_name),
      support_email = case when p_support_email is not null then nullif(trim(p_support_email), '') else support_email end,
      default_due_days = coalesce(p_default_due_days, default_due_days),
      invoice_footer_notes = case when p_invoice_footer_notes is not null then nullif(trim(p_invoice_footer_notes), '') else invoice_footer_notes end,
      updated_by = auth.uid()
    where id = v_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Reports summary RPC
-- ---------------------------------------------------------------------------

create or replace function public.platform_reports_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_metrics jsonb;
  v_by_status jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'platform_admin_required';
  end if;

  v_metrics := public.platform_dashboard_metrics();

  select coalesce(jsonb_agg(jsonb_build_object('status', status, 'count', cnt, 'total_php', total)), '[]'::jsonb)
  into v_by_status
  from (
    select status::text, count(*)::int as cnt, sum(amount_php) as total
    from public.platform_subscription_invoices
    group by status
  ) x;

  return jsonb_build_object(
    'metrics', v_metrics,
    'invoices_by_status', v_by_status,
    'generated_at', now()
  );
end;
$$;

grant select on public.platform_subscription_invoices to authenticated;
grant select on public.platform_operator_settings to authenticated;
grant execute on function public.platform_dashboard_metrics() to authenticated;
grant execute on function public.platform_list_invoices(uuid, public.platform_invoice_status, int) to authenticated;
grant execute on function public.platform_create_invoice(uuid, numeric, date, text, text) to authenticated;
grant execute on function public.platform_send_invoice(uuid, text) to authenticated;
grant execute on function public.platform_mark_invoice_paid(uuid) to authenticated;
grant execute on function public.platform_get_operator_settings() to authenticated;
grant execute on function public.platform_upsert_operator_settings(text, text, int, text) to authenticated;
grant execute on function public.platform_reports_summary() to authenticated;
grant execute on function public.platform_next_invoice_number() to authenticated;