-- Billing & trial reminders — in-app alerts + email outbox (pending until mail provider is connected; no Resend required)

create type public.notification_channel as enum ('email', 'in_app');

create type public.notification_delivery_status as enum (
  'pending',
  'sent',
  'skipped_no_provider',
  'failed',
  'cancelled'
);

create type public.notification_kind as enum (
  'client_invoice_payment_reminder',
  'saas_subscription_payment_reminder',
  'trial_ending_reminder'
);

create table public.firm_billing_notification_settings (
  firm_id uuid primary key references public.firms (id) on delete cascade,
  client_reminder_days_before int not null default 3 check (client_reminder_days_before between 1 and 30),
  trial_reminder_days_before int not null default 3 check (trial_reminder_days_before between 1 and 14),
  auto_client_reminders_enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id)
);

create trigger firm_billing_notification_settings_set_updated_at
before update on public.firm_billing_notification_settings
for each row execute function public.set_updated_at();

create table public.notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  kind public.notification_kind not null,
  channel public.notification_channel not null,
  status public.notification_delivery_status not null default 'pending',
  recipient_email text,
  subject text not null,
  body_text text not null,
  payload jsonb not null default '{}'::jsonb,
  entity_type text not null,
  entity_id uuid not null,
  idempotency_key text not null,
  scheduled_for timestamptz not null default now(),
  processed_at timestamptz,
  error_message text,
  created_at timestamptz not null default now(),
  constraint notification_deliveries_idempotency_unique unique (idempotency_key)
);

create index notification_deliveries_firm_status_idx
  on public.notification_deliveries (firm_id, status, created_at desc);

create index notification_deliveries_pending_idx
  on public.notification_deliveries (status, scheduled_for)
  where status = 'pending';

alter table public.firm_billing_notification_settings enable row level security;
alter table public.notification_deliveries enable row level security;

create policy firm_billing_notification_settings_read on public.firm_billing_notification_settings
for select to authenticated
using (public.has_active_firm_membership(firm_id) and public.has_permission(firm_id, 'billing.read'));

create policy firm_billing_notification_settings_write on public.firm_billing_notification_settings
for all to authenticated
using (public.has_active_firm_membership(firm_id) and public.has_permission(firm_id, 'billing.issue'))
with check (public.has_active_firm_membership(firm_id) and public.has_permission(firm_id, 'billing.issue'));

create policy notification_deliveries_read on public.notification_deliveries
for select to authenticated
using (public.has_active_firm_membership(firm_id) and public.has_permission(firm_id, 'billing.read'));

-- ---------------------------------------------------------------------------
-- Settings RPCs
-- ---------------------------------------------------------------------------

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
      'auto_client_reminders_enabled', true
    );
  end if;

  return jsonb_build_object(
    'client_reminder_days_before', v_row.client_reminder_days_before,
    'trial_reminder_days_before', v_row.trial_reminder_days_before,
    'auto_client_reminders_enabled', v_row.auto_client_reminders_enabled
  );
end;
$$;

create or replace function public.upsert_firm_billing_notification_settings(
  p_firm_id uuid,
  p_client_reminder_days_before int default 3,
  p_trial_reminder_days_before int default 3,
  p_auto_client_reminders_enabled boolean default true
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
    firm_id, client_reminder_days_before, trial_reminder_days_before, auto_client_reminders_enabled, updated_by
  ) values (
    p_firm_id,
    greatest(least(coalesce(p_client_reminder_days_before, 3), 30), 1),
    greatest(least(coalesce(p_trial_reminder_days_before, 3), 14), 1),
    coalesce(p_auto_client_reminders_enabled, true),
    auth.uid()
  )
  on conflict (firm_id) do update set
    client_reminder_days_before = excluded.client_reminder_days_before,
    trial_reminder_days_before = excluded.trial_reminder_days_before,
    auto_client_reminders_enabled = excluded.auto_client_reminders_enabled,
    updated_by = auth.uid();
end;
$$;

-- ---------------------------------------------------------------------------
-- Queue helper (idempotent)
-- ---------------------------------------------------------------------------

create or replace function public.queue_notification_delivery(
  p_firm_id uuid,
  p_kind public.notification_kind,
  p_channel public.notification_channel,
  p_recipient_email text,
  p_subject text,
  p_body_text text,
  p_entity_type text,
  p_entity_id uuid,
  p_idempotency_key text,
  p_payload jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  insert into public.notification_deliveries (
    firm_id, kind, channel, recipient_email, subject, body_text, payload,
    entity_type, entity_id, idempotency_key, status
  ) values (
    p_firm_id, p_kind, p_channel, nullif(trim(p_recipient_email), ''), trim(p_subject), trim(p_body_text),
    coalesce(p_payload, '{}'::jsonb), p_entity_type, p_entity_id, trim(p_idempotency_key),
    case
      when p_channel = 'email' and nullif(trim(p_recipient_email), '') is null then 'failed'::public.notification_delivery_status
      else 'pending'::public.notification_delivery_status
    end
  )
  on conflict (idempotency_key) do nothing
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.firm_primary_billing_email(p_firm_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select u.email
      from public.firm_memberships fm
      join auth.users u on u.id = fm.user_id
      join public.membership_roles fmr on fmr.membership_id = fm.id
      join public.roles r on r.id = fmr.role_id
      where fm.firm_id = p_firm_id
        and fm.status = 'active'
        and r.code in ('managing_partner', 'firm_admin')
      order by case r.code when 'managing_partner' then 0 else 1 end, fm.joined_at nulls last
      limit 1
    ),
  (
    select u.email
    from public.firm_memberships fm
    join auth.users u on u.id = fm.user_id
    where fm.firm_id = p_firm_id and fm.status = 'active'
    order by fm.joined_at nulls last
    limit 1
  ));
$$;

-- ---------------------------------------------------------------------------
-- Scheduled processor (no external SMTP — email rows stay pending for Resend later)
-- ---------------------------------------------------------------------------

create or replace function public.run_scheduled_billing_notifications(p_as_of date default current_date)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_firm record;
  v_settings public.firm_billing_notification_settings%rowtype;
  v_client_days int;
  v_trial_days int;
  v_inv record;
  v_saas record;
  v_balance numeric;
  v_key text;
  v_queued_email int := 0;
  v_queued_in_app int := 0;
  v_skipped int := 0;
  v_trial record;
  v_billing_email text;
  v_saas_to text;
begin
  for v_firm in select id from public.firms where status = 'active' loop
    select * into v_settings from public.firm_billing_notification_settings where firm_id = v_firm.id;
    v_client_days := coalesce(v_settings.client_reminder_days_before, 3);
    v_trial_days := coalesce(v_settings.trial_reminder_days_before, 3);
    v_billing_email := public.firm_primary_billing_email(v_firm.id);

  -- Client invoice reminders (firm professional billing)
    if coalesce(v_settings.auto_client_reminders_enabled, true) then
      for v_inv in
        select
          i.id,
          i.invoice_number,
          i.due_date,
          i.total,
          i.amount_paid,
          i.currency,
          c.display_name as client_name,
          c.email as client_email
        from public.invoices i
        left join public.contacts c on c.id = i.client_contact_id
        where i.firm_id = v_firm.id
          and i.status in ('issued', 'partially_paid')
          and i.due_date = (p_as_of + v_client_days)
      loop
        v_balance := greatest(v_inv.total - v_inv.amount_paid, 0);
        if v_balance <= 0 then
          v_skipped := v_skipped + 1;
          continue;
        end if;

        v_key := format('client_inv:%s:%s:%s', v_inv.id, v_client_days, p_as_of);
        perform public.queue_notification_delivery(
          v_firm.id,
          'client_invoice_payment_reminder',
          'in_app',
          null,
          format('Payment due in %s days — %s', v_client_days, coalesce(v_inv.invoice_number, 'Invoice')),
          format(
            'Invoice %s for %s is due on %s. Outstanding balance: %s %s.',
            coalesce(v_inv.invoice_number, v_inv.id::text),
            coalesce(v_inv.client_name, 'Client'),
            v_inv.due_date,
            v_inv.currency,
            to_char(v_balance, 'FM999,999,990.00')
          ),
          'invoice',
          v_inv.id,
          v_key || ':in_app',
          jsonb_build_object('due_date', v_inv.due_date, 'balance', v_balance, 'client_name', v_inv.client_name)
        );
        v_queued_in_app := v_queued_in_app + 1;

        if v_inv.client_email is not null then
          if public.queue_notification_delivery(
            v_firm.id,
            'client_invoice_payment_reminder',
            'email',
            v_inv.client_email,
            format('Payment reminder — invoice %s due in %s days', coalesce(v_inv.invoice_number, ''), v_client_days),
            format(
              E'Dear %s,\n\nThis is a friendly reminder that invoice %s for %s %s is due on %s.\n\nThank you.',
              coalesce(v_inv.client_name, 'Client'),
              coalesce(v_inv.invoice_number, ''),
              v_inv.currency,
              to_char(v_balance, 'FM999,999,990.00'),
              v_inv.due_date
            ),
            'invoice',
            v_inv.id,
            v_key || ':email',
            jsonb_build_object('to', v_inv.client_email, 'invoice_id', v_inv.id)
          ) is not null then
            v_queued_email := v_queued_email + 1;
          end if;
        else
          v_skipped := v_skipped + 1;
        end if;
      end loop;
    end if;

    -- CounselOne SaaS subscription invoice (firm as customer)
    for v_saas in
      select i.id, i.invoice_number, i.due_date, i.amount_php, i.sent_to_email, f.name as firm_name
      from public.platform_subscription_invoices i
      join public.firms f on f.id = i.firm_id
      where i.firm_id = v_firm.id
        and i.status = 'sent'
        and i.due_date = (p_as_of + 3)
    loop
      v_key := format('saas_inv:%s:3:%s', v_saas.id, p_as_of);
      v_saas_to := coalesce(nullif(trim(v_saas.sent_to_email), ''), v_billing_email);
      perform public.queue_notification_delivery(
          v_firm.id,
          'saas_subscription_payment_reminder',
          'in_app',
          null,
          format('CounselOne subscription payment due in 3 days — %s', v_saas.invoice_number),
          format('Subscription invoice %s (PHP %s) is due on %s.', v_saas.invoice_number, to_char(v_saas.amount_php, 'FM999,999,990.00'), v_saas.due_date),
          'platform_subscription_invoice',
          v_saas.id,
          v_key || ':in_app',
          jsonb_build_object('due_date', v_saas.due_date, 'amount_php', v_saas.amount_php)
        );
      v_queued_in_app := v_queued_in_app + 1;

      if v_saas_to is not null then
        if public.queue_notification_delivery(
            v_firm.id,
            'saas_subscription_payment_reminder',
            'email',
            v_saas_to,
            format('CounselOne subscription payment due in 3 days — %s', v_saas.invoice_number),
            format(
              E'Dear %s,\n\nYour CounselOne subscription invoice %s (PHP %s) is due on %s.\n\nPay via Subscription settings in your workspace.',
              v_saas.firm_name,
              v_saas.invoice_number,
              to_char(v_saas.amount_php, 'FM999,999,990.00'),
              v_saas.due_date
            ),
            'platform_subscription_invoice',
            v_saas.id,
            v_key || ':email',
            jsonb_build_object('to', v_saas_to)
          ) is not null then
          v_queued_email := v_queued_email + 1;
        end if;
      end if;
    end loop;

    -- Trial ending reminder (firm admins / billing contact)
    select
      p.account_type,
      p.trial_ends_at,
      greatest(0, ceil(extract(epoch from (p.trial_ends_at - now())) / 86400.0))::int as days_left
    into v_trial
    from public.firm_subscription_profiles p
    where p.firm_id = v_firm.id
      and p.account_type = 'trial'
      and p.trial_ends_at is not null
      and p.billing_status is distinct from 'active'::public.firm_billing_status;

    if found and v_trial.trial_ends_at::date = (p_as_of + v_trial_days) then
      v_key := format('trial:%s:%s:%s', v_firm.id, v_trial_days, p_as_of);
      perform public.queue_notification_delivery(
        v_firm.id,
        'trial_ending_reminder',
        'in_app',
        null,
        format('Free trial ends in %s days', v_trial_days),
        format('Your CounselOne trial ends on %s. Activate a subscription to keep access.', v_trial.trial_ends_at::date),
        'firm_subscription',
        v_firm.id,
        v_key || ':in_app',
        jsonb_build_object('trial_ends_at', v_trial.trial_ends_at)
      );
      v_queued_in_app := v_queued_in_app + 1;

      if v_billing_email is not null then
        if public.queue_notification_delivery(
          v_firm.id,
          'trial_ending_reminder',
          'email',
          v_billing_email,
          format('Your CounselOne trial ends in %s days', v_trial_days),
          format(
            E'Your CounselOne free trial for your firm ends on %s (%s days from now).\n\nOpen Subscription settings to activate your plan.',
            v_trial.trial_ends_at::date,
            v_trial_days
          ),
          'firm_subscription',
          v_firm.id,
          v_key || ':email',
          jsonb_build_object('to', v_billing_email)
        ) is not null then
          v_queued_email := v_queued_email + 1;
        end if;
      end if;
    end if;
  end loop;

  return jsonb_build_object(
    'as_of', p_as_of,
    'queued_email', v_queued_email,
    'queued_in_app', v_queued_in_app,
    'skipped', v_skipped,
    'email_note', 'Email rows remain pending until a mail provider worker sends them'
  );
end;
$$;

-- Workspace banners (trial countdown + SaaS payment due)
create or replace function public.get_firm_workspace_banners(p_firm_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_row public.firm_subscription_profiles%rowtype;
  v_trial_days int;
  v_saas record;
  v_trial jsonb := 'null'::jsonb;
  v_payment jsonb := 'null'::jsonb;
begin
  if not public.has_active_firm_membership(p_firm_id) then
    raise exception 'not_a_member';
  end if;

  select * into v_row from public.firm_subscription_profiles where firm_id = p_firm_id;

  if v_row.account_type = 'trial'
     and v_row.trial_ends_at is not null
     and v_row.billing_status is distinct from 'active'::public.firm_billing_status then
    v_trial_days := greatest(0, ceil(extract(epoch from (v_row.trial_ends_at - now())) / 86400.0))::int;
    v_trial := jsonb_build_object(
      'show', true,
      'expired', v_row.trial_ends_at <= now(),
      'days_remaining', v_trial_days,
      'trial_ends_at', v_row.trial_ends_at,
      'hours_remaining', greatest(0, floor(extract(epoch from (v_row.trial_ends_at - now())) / 3600.0))::int
    );
  elsif v_row.account_type <> 'partner'
     and v_row.trial_ends_at is not null
     and v_row.trial_ends_at <= now()
     and v_row.billing_status is distinct from 'active'::public.firm_billing_status then
    v_trial := jsonb_build_object('show', true, 'expired', true, 'days_remaining', 0, 'trial_ends_at', v_row.trial_ends_at, 'hours_remaining', 0);
  end if;

  select
    i.id,
    i.invoice_number,
    i.due_date,
    i.amount_php,
    (i.due_date - current_date) as days_until_due
  into v_saas
  from public.platform_subscription_invoices i
  where i.firm_id = p_firm_id
    and i.status = 'sent'
    and i.due_date >= current_date
    and i.due_date <= (current_date + 3)
  order by i.due_date asc
  limit 1;

  if found then
    v_payment := jsonb_build_object(
      'show', true,
      'invoice_id', v_saas.id,
      'invoice_number', v_saas.invoice_number,
      'due_date', v_saas.due_date,
      'amount_php', v_saas.amount_php,
      'days_until_due', v_saas.days_until_due
    );
  end if;

  return jsonb_build_object('trial', v_trial, 'saas_payment_due', v_payment);
end;
$$;

create or replace function public.list_firm_notification_deliveries(
  p_firm_id uuid,
  p_limit int default 25
)
returns table (
  id uuid,
  kind public.notification_kind,
  channel public.notification_channel,
  status public.notification_delivery_status,
  recipient_email text,
  subject text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.has_active_firm_membership(p_firm_id) or not public.has_permission(p_firm_id, 'billing.read') then
    raise exception 'missing_permission';
  end if;

  return query
  select
    d.id,
    d.kind,
    d.channel,
    d.status,
    d.recipient_email,
    d.subject,
    d.created_at
  from public.notification_deliveries d
  where d.firm_id = p_firm_id
  order by d.created_at desc
  limit greatest(least(coalesce(p_limit, 25), 100), 1);
end;
$$;

revoke all on function public.run_scheduled_billing_notifications(date) from public;
grant execute on function public.run_scheduled_billing_notifications(date) to service_role;

grant execute on function public.get_firm_billing_notification_settings(uuid) to authenticated;
grant execute on function public.upsert_firm_billing_notification_settings(uuid, int, int, boolean) to authenticated;
grant execute on function public.get_firm_workspace_banners(uuid) to authenticated;
grant execute on function public.list_firm_notification_deliveries(uuid, int) to authenticated;