-- Firm billing finish: BIR invoice numbering, notification settings, report RPCs, resend invoice email

create or replace function public.next_invoice_number(p_firm_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prefix text := 'INV';
  v_next int;
  v_year text := to_char(current_date, 'YYYY');
  v_num text;
  v_bp public.firm_bir_profiles%rowtype;
begin
  select * into v_bp from public.firm_bir_profiles where firm_id = p_firm_id for update;
  if found then
    v_prefix := coalesce(nullif(trim(v_bp.invoice_series_prefix), ''), 'INV');
    v_next := greatest(v_bp.invoice_next_number, 1);
    v_num := v_prefix || '-' || v_year || '-' || lpad(v_next::text, 4, '0');
    update public.firm_bir_profiles
    set invoice_next_number = v_next + 1, updated_by = auth.uid()
    where firm_id = p_firm_id;
    return v_num;
  end if;

  select count(*) + 1 into v_next
  from public.invoices
  where firm_id = p_firm_id
    and invoice_number is not null
    and invoice_number like 'INV-' || v_year || '-%';

  return 'INV-' || v_year || '-' || lpad(v_next::text, 4, '0');
end;
$$;

create or replace function public.get_firm_invoice_numbering_status(p_firm_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_prefix text := 'INV';
  v_next int := 1;
  v_issued int;
  v_void int;
  v_last text;
begin
  if not public.has_permission(p_firm_id, 'billing.read') then
    raise exception 'missing_permission';
  end if;

  select coalesce(bp.invoice_series_prefix, 'INV'), coalesce(bp.invoice_next_number, 1)
  into v_prefix, v_next
  from public.firm_bir_profiles bp
  where bp.firm_id = p_firm_id;

  select count(*)::int into v_issued
  from public.invoices i
  where i.firm_id = p_firm_id and i.status in ('issued', 'partially_paid', 'paid');

  select count(*)::int into v_void
  from public.invoices i where i.firm_id = p_firm_id and i.status = 'void';

  select i.invoice_number into v_last
  from public.invoices i
  where i.firm_id = p_firm_id and i.invoice_number is not null
  order by i.issue_date desc nulls last, i.created_at desc
  limit 1;

  return jsonb_build_object(
    'prefix', v_prefix,
    'next_number', v_next,
    'issued_count', v_issued,
    'void_count', v_void,
    'last_issued_number', v_last
  );
end;
$$;

create or replace function public.get_firm_billing_notification_settings(p_firm_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_row public.firm_billing_notification_settings%rowtype;
begin
  if not public.has_active_firm_membership(p_firm_id) or not public.has_permission(p_firm_id, 'billing.read') then
    raise exception 'missing_permission';
  end if;

  select * into v_row from public.firm_billing_notification_settings where firm_id = p_firm_id;
  if not found then
    return jsonb_build_object(
      'client_reminder_days_before', 3,
      'trial_reminder_days_before', 3,
      'auto_client_reminders_enabled', true,
      'auto_notify_on_issue', true
    );
  end if;

  return jsonb_build_object(
    'client_reminder_days_before', v_row.client_reminder_days_before,
    'trial_reminder_days_before', v_row.trial_reminder_days_before,
    'auto_client_reminders_enabled', v_row.auto_client_reminders_enabled,
    'auto_notify_on_issue', coalesce(v_row.auto_notify_on_issue, true)
  );
end;
$$;

create or replace function public.upsert_firm_billing_notification_settings(
  p_firm_id uuid,
  p_client_reminder_days_before int default 3,
  p_trial_reminder_days_before int default 3,
  p_auto_client_reminders_enabled boolean default true,
  p_auto_notify_on_issue boolean default true
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_active_firm_membership(p_firm_id) or not public.has_permission(p_firm_id, 'billing.issue') then
    raise exception 'missing_permission';
  end if;

  insert into public.firm_billing_notification_settings (
    firm_id, client_reminder_days_before, trial_reminder_days_before,
    auto_client_reminders_enabled, auto_notify_on_issue, updated_by
  ) values (
    p_firm_id,
    greatest(least(coalesce(p_client_reminder_days_before, 3), 30), 1),
    greatest(least(coalesce(p_trial_reminder_days_before, 3), 14), 1),
    coalesce(p_auto_client_reminders_enabled, true),
    coalesce(p_auto_notify_on_issue, true),
    auth.uid()
  )
  on conflict (firm_id) do update set
    client_reminder_days_before = excluded.client_reminder_days_before,
    trial_reminder_days_before = excluded.trial_reminder_days_before,
    auto_client_reminders_enabled = excluded.auto_client_reminders_enabled,
    auto_notify_on_issue = excluded.auto_notify_on_issue,
    updated_by = auth.uid();
end;
$$;

create or replace function public.firm_resend_client_invoice_notification(p_firm_id uuid, p_invoice_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv public.invoices%rowtype;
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
  if not found or v_inv.status = 'draft' then
    raise exception 'invoice_not_issued';
  end if;

  select c.email, c.display_name into v_client_email, v_client_name
  from public.contacts c where c.id = v_inv.client_contact_id;
  select name into v_firm_name from public.firms where id = p_firm_id;

  v_key := format('client_issued:%s:resend:%s', p_invoice_id, floor(extract(epoch from now()))::bigint);

  if v_client_email is null then
    raise exception 'no_client_email';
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

  select public.queue_notification_delivery(
    p_firm_id,
    'client_invoice_issued',
    'email',
    v_client_email,
    coalesce(v_subj, 'Invoice from ' || coalesce(v_firm_name, '')),
    coalesce(v_body, 'Please see your invoice.'),
    'invoice',
    p_invoice_id,
    v_key || ':email',
    jsonb_build_object('to', v_client_email, 'invoice_id', p_invoice_id, 'resend', true)
  ) into v_email_id;

  return jsonb_build_object('queued', v_email_id is not null);
end;
$$;

create or replace function public.get_firm_revenue_by_client(p_firm_id uuid, p_currency char(3) default null)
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

  select coalesce(jsonb_agg(jsonb_build_object('client', client_name, 'revenue', revenue) order by revenue desc), '[]'::jsonb)
  into v_rows
  from (
    select coalesce(c.display_name, '—') as client_name, sum(i.total) as revenue
    from public.invoices i
    left join public.contacts c on c.id = i.client_contact_id
    where i.firm_id = p_firm_id and i.currency = v_currency
      and i.status in ('issued', 'partially_paid', 'paid')
    group by 1
  ) s;

  return jsonb_build_object('currency', v_currency, 'rows', v_rows);
end;
$$;

create or replace function public.get_firm_collections_report(p_firm_id uuid, p_currency char(3) default null)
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
    'month', s.month,
    'method', s.method,
    'amount', s.amount
  ) order by s.sort_on desc), '[]'::jsonb) into v_rows
  from (
    select
      to_char(p.paid_on, 'Mon YYYY') as month,
      p.method,
      sum(p.amount) as amount,
      min(p.paid_on) as sort_on
    from public.payments p
    where p.firm_id = p_firm_id and p.currency = v_currency
      and p.paid_on >= (current_date - interval '12 months')
    group by to_char(p.paid_on, 'Mon YYYY'), p.method
  ) s;

  return jsonb_build_object('currency', v_currency, 'rows', v_rows);
end;
$$;

create or replace function public.get_firm_expense_report_summary(p_firm_id uuid, p_currency char(3) default null)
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
  if not public.has_permission(p_firm_id, 'expense.read') then raise exception 'missing_permission'; end if;
  select coalesce(nullif(upper(trim(p_currency)), ''), default_currency) into v_currency from public.firms where id = p_firm_id;

  select coalesce(sum(e.amount), 0) into v_total
  from public.expenses e
  where e.firm_id = p_firm_id and e.currency = v_currency and e.status = 'approved';

  select coalesce(jsonb_agg(jsonb_build_object('category', cat, 'amount', amt) order by amt desc), '[]'::jsonb) into v_rows
  from (
    select coalesce(ec.name, 'Uncategorized') as cat, sum(e.amount) as amt
    from public.expenses e
    left join public.expense_categories ec on ec.id = e.category_id
    where e.firm_id = p_firm_id and e.currency = v_currency and e.status = 'approved'
    group by 1
  ) s;

  return jsonb_build_object('currency', v_currency, 'total', v_total, 'by_category', v_rows);
end;
$$;

create or replace function public.get_firm_statement_of_account(p_firm_id uuid, p_currency char(3) default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_currency char(3);
  v_clients jsonb;
begin
  if not public.has_permission(p_firm_id, 'billing.read') then raise exception 'missing_permission'; end if;
  select coalesce(nullif(upper(trim(p_currency)), ''), default_currency) into v_currency from public.firms where id = p_firm_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'client', client_name,
    'invoices', invoices,
    'total_balance', total_balance
  ) order by total_balance desc), '[]'::jsonb) into v_clients
  from (
    select
      coalesce(c.display_name, '—') as client_name,
      jsonb_agg(jsonb_build_object(
        'invoice_number', coalesce(i.invoice_number, i.id::text),
        'due_date', i.due_date,
        'total', i.total,
        'balance', greatest(i.total - i.amount_paid, 0)
      ) order by i.due_date) as invoices,
      sum(greatest(i.total - i.amount_paid, 0)) as total_balance
    from public.invoices i
    left join public.contacts c on c.id = i.client_contact_id
    where i.firm_id = p_firm_id and i.currency = v_currency
      and i.status in ('issued', 'partially_paid')
      and greatest(i.total - i.amount_paid, 0) > 0
    group by coalesce(c.display_name, '—')
  ) x;

  return jsonb_build_object('currency', v_currency, 'clients', v_clients, 'as_of', current_date::text);
end;
$$;

grant execute on function public.get_firm_invoice_numbering_status(uuid) to authenticated;
grant execute on function public.firm_resend_client_invoice_notification(uuid, uuid) to authenticated;
grant execute on function public.get_firm_revenue_by_client(uuid, char) to authenticated;
grant execute on function public.get_firm_collections_report(uuid, char) to authenticated;
grant execute on function public.get_firm_expense_report_summary(uuid, char) to authenticated;
grant execute on function public.get_firm_statement_of_account(uuid, char) to authenticated;