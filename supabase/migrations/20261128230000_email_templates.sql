-- Editable email templates (platform defaults + optional firm overrides)

create table public.email_templates (
  id uuid primary key default gen_random_uuid(),
  template_key text not null,
  firm_id uuid references public.firms (id) on delete cascade,
  audience text not null check (audience in ('client', 'firm', 'member')),
  title text not null,
  description text not null default '',
  subject_template text not null,
  body_template text not null,
  variable_hints text[] not null default '{}',
  sort_order int not null default 0,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id)
);

-- Platform defaults: firm_id IS NULL (cannot use NULL in a composite PRIMARY KEY)
create unique index email_templates_platform_key_idx
  on public.email_templates (template_key)
  where firm_id is null;

create unique index email_templates_firm_override_idx
  on public.email_templates (template_key, firm_id)
  where firm_id is not null;

create trigger email_templates_set_updated_at
before update on public.email_templates
for each row execute function public.set_updated_at();

alter table public.email_templates enable row level security;

create policy email_templates_platform_select on public.email_templates
for select to authenticated
using (firm_id is null and public.is_platform_admin());

create policy email_templates_firm_select on public.email_templates
for select to authenticated
using (
  firm_id is not null
  and public.has_active_firm_membership(firm_id)
  and public.has_permission(firm_id, 'billing.read')
  and audience = 'client'
);

insert into public.email_templates (
  template_key, firm_id, audience, title, description, subject_template, body_template, variable_hints, sort_order
) values
(
  'client_invoice_payment_reminder',
  null,
  'client',
  'Client invoice payment reminder',
  'Sent to a client contact before their professional invoice is due (scheduled reminders).',
  'Payment reminder — invoice {{invoice_number}} due in {{days_before_due}} days',
  E'Dear {{client_name}},\n\nThis is a friendly reminder that invoice {{invoice_number}} for {{currency}} {{balance}} is due on {{due_date}}.\n\nThank you.',
  array['client_name', 'invoice_number', 'currency', 'balance', 'due_date', 'days_before_due'],
  10
),
(
  'client_invoice_issued',
  null,
  'client',
  'Invoice issued (preview)',
  'When a firm issues an invoice to a client — wire when outbound email is enabled.',
  'Invoice {{invoice_number}} from {{firm_name}}',
  E'Dear {{client_name}},\n\nPlease find your invoice {{invoice_number}} for {{currency}} {{total}}, due {{due_date}}.\n\n{{firm_name}}',
  array['client_name', 'invoice_number', 'firm_name', 'currency', 'total', 'due_date'],
  20
),
(
  'saas_subscription_payment_reminder',
  null,
  'firm',
  'CounselOne subscription payment reminder',
  'Sent to the firm billing contact when a platform subscription invoice is due soon.',
  'CounselOne subscription payment due in {{days_before_due}} days — {{invoice_number}}',
  E'Dear {{firm_name}},\n\nYour CounselOne subscription invoice {{invoice_number}} (PHP {{amount_php}}) is due on {{due_date}}.\n\nPay via Subscription settings in your workspace.',
  array['firm_name', 'invoice_number', 'amount_php', 'due_date', 'days_before_due'],
  30
),
(
  'trial_ending_reminder',
  null,
  'firm',
  'Free trial ending',
  'Sent to the firm billing contact before the CounselOne trial ends.',
  'Your CounselOne trial ends in {{days_before_due}} days',
  E'Your CounselOne free trial ends on {{trial_end_date}} ({{days_before_due}} days from now).\n\nOpen Subscription settings to activate your plan.',
  array['trial_end_date', 'days_before_due', 'firm_name'],
  40
),
(
  'team_invitation',
  null,
  'member',
  'Team invitation',
  'Sent when a firm invites a colleague (after Resend is connected).',
  'Invitation to join {{firm_name}} on CounselOne',
  E'You have been invited to join {{firm_name}} on CounselOne.\n\nAccept your invitation: {{invite_link}}',
  array['firm_name', 'invite_link', 'invitee_email'],
  50
);

-- ---------------------------------------------------------------------------
-- Interpolation + resolution
-- ---------------------------------------------------------------------------

create or replace function public.interpolate_email_template(p_template text, p_vars jsonb)
returns text
language plpgsql
immutable
as $$
declare
  v_result text := coalesce(p_template, '');
  v_key text;
  v_val text;
begin
  for v_key, v_val in select key, value from jsonb_each_text(coalesce(p_vars, '{}'::jsonb)) loop
    v_result := replace(v_result, '{{' || v_key || '}}', coalesce(v_val, ''));
  end loop;
  return v_result;
end;
$$;

create or replace function public.resolve_email_template(
  p_template_key text,
  p_firm_id uuid,
  p_vars jsonb
)
returns table (subject text, body text)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_row public.email_templates%rowtype;
begin
  if p_firm_id is not null then
    select * into v_row
    from public.email_templates t
    where t.template_key = p_template_key and t.firm_id = p_firm_id;
  end if;

  if not found then
    select * into v_row
    from public.email_templates t
    where t.template_key = p_template_key and t.firm_id is null;
  end if;

  if not found then
    subject := null;
    body := null;
    return;
  end if;

  subject := public.interpolate_email_template(v_row.subject_template, p_vars);
  body := public.interpolate_email_template(v_row.body_template, p_vars);
  return next;
end;
$$;

-- ---------------------------------------------------------------------------
-- Platform admin APIs
-- ---------------------------------------------------------------------------

create or replace function public.platform_list_email_templates()
returns setof public.email_templates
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
  select *
  from public.email_templates
  where firm_id is null
  order by sort_order, title;
end;
$$;

create or replace function public.platform_upsert_email_template(
  p_template_key text,
  p_subject_template text,
  p_body_template text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'platform_admin_required';
  end if;

  update public.email_templates set
    subject_template = trim(p_subject_template),
    body_template = trim(p_body_template),
    updated_by = auth.uid()
  where template_key = p_template_key and firm_id is null;

  if not found then
    raise exception 'email_template_not_found';
  end if;
end;
$$;

create or replace function public.firm_list_client_email_templates(p_firm_id uuid)
returns table (
  template_key text,
  audience text,
  title text,
  description text,
  subject_template text,
  body_template text,
  variable_hints text[],
  is_override boolean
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
    p.template_key,
    p.audience,
    p.title,
    p.description,
    coalesce(f.subject_template, p.subject_template) as subject_template,
    coalesce(f.body_template, p.body_template) as body_template,
    p.variable_hints,
    (f.firm_id is not null) as is_override
  from public.email_templates p
  left join public.email_templates f
    on f.template_key = p.template_key and f.firm_id = p_firm_id
  where p.firm_id is null and p.audience = 'client'
  order by p.sort_order;
end;
$$;

create or replace function public.firm_upsert_client_email_template(
  p_firm_id uuid,
  p_template_key text,
  p_subject_template text,
  p_body_template text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_base public.email_templates%rowtype;
begin
  if not public.has_active_firm_membership(p_firm_id) or not public.has_permission(p_firm_id, 'billing.issue') then
    raise exception 'missing_permission';
  end if;

  select * into v_base
  from public.email_templates
  where template_key = p_template_key and firm_id is null and audience = 'client';

  if not found then
    raise exception 'email_template_not_found';
  end if;

  insert into public.email_templates (
    template_key, firm_id, audience, title, description,
    subject_template, body_template, variable_hints, sort_order, updated_by
  ) values (
    p_template_key,
    p_firm_id,
    'client',
    v_base.title,
    v_base.description,
    trim(p_subject_template),
    trim(p_body_template),
    v_base.variable_hints,
    v_base.sort_order,
    auth.uid()
  )
  on conflict (template_key, firm_id) do update set
    subject_template = excluded.subject_template,
    body_template = excluded.body_template,
    updated_by = auth.uid();
end;
$$;

-- Patch scheduler to use templates for email channel subjects/bodies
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
  v_vars jsonb;
  v_subj text;
  v_body text;
begin
  for v_firm in select id from public.firms where status = 'active' loop
    select * into v_settings from public.firm_billing_notification_settings where firm_id = v_firm.id;
    v_client_days := coalesce(v_settings.client_reminder_days_before, 3);
    v_trial_days := coalesce(v_settings.trial_reminder_days_before, 3);
    v_billing_email := public.firm_primary_billing_email(v_firm.id);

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
          c.email as client_email,
          f.name as firm_name
        from public.invoices i
        left join public.contacts c on c.id = i.client_contact_id
        join public.firms f on f.id = i.firm_id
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
          v_vars := jsonb_build_object(
            'client_name', coalesce(v_inv.client_name, 'Client'),
            'invoice_number', coalesce(v_inv.invoice_number, ''),
            'currency', v_inv.currency,
            'balance', to_char(v_balance, 'FM999,999,990.00'),
            'due_date', v_inv.due_date::text,
            'days_before_due', v_client_days::text,
            'firm_name', v_inv.firm_name
          );
          select t.subject, t.body into v_subj, v_body
          from public.resolve_email_template('client_invoice_payment_reminder', v_firm.id, v_vars) t;
          v_subj := coalesce(v_subj, format('Payment reminder — invoice %s due in %s days', coalesce(v_inv.invoice_number, ''), v_client_days));
          v_body := coalesce(v_body, format(E'Dear %s,\n\nInvoice %s is due on %s.', coalesce(v_inv.client_name, 'Client'), coalesce(v_inv.invoice_number, ''), v_inv.due_date));

          if public.queue_notification_delivery(
            v_firm.id,
            'client_invoice_payment_reminder',
            'email',
            v_inv.client_email,
            v_subj,
            v_body,
            'invoice',
            v_inv.id,
            v_key || ':email',
            jsonb_build_object('to', v_inv.client_email, 'invoice_id', v_inv.id, 'template_key', 'client_invoice_payment_reminder')
          ) is not null then
            v_queued_email := v_queued_email + 1;
          end if;
        else
          v_skipped := v_skipped + 1;
        end if;
      end loop;
    end if;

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
        v_vars := jsonb_build_object(
          'firm_name', v_saas.firm_name,
          'invoice_number', v_saas.invoice_number,
          'amount_php', to_char(v_saas.amount_php, 'FM999,999,990.00'),
          'due_date', v_saas.due_date::text,
          'days_before_due', '3'
        );
        select t.subject, t.body into v_subj, v_body
        from public.resolve_email_template('saas_subscription_payment_reminder', null, v_vars) t;

        if public.queue_notification_delivery(
          v_firm.id,
          'saas_subscription_payment_reminder',
          'email',
          v_saas_to,
          coalesce(v_subj, format('CounselOne subscription payment due in 3 days — %s', v_saas.invoice_number)),
          coalesce(v_body, format(E'Dear %s,\n\nInvoice %s is due on %s.', v_saas.firm_name, v_saas.invoice_number, v_saas.due_date)),
          'platform_subscription_invoice',
          v_saas.id,
          v_key || ':email',
          jsonb_build_object('to', v_saas_to, 'template_key', 'saas_subscription_payment_reminder')
        ) is not null then
          v_queued_email := v_queued_email + 1;
        end if;
      end if;
    end loop;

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
        v_vars := jsonb_build_object(
          'trial_end_date', v_trial.trial_ends_at::date::text,
          'days_before_due', v_trial_days::text,
          'firm_name', (select name from public.firms where id = v_firm.id)
        );
        select t.subject, t.body into v_subj, v_body
        from public.resolve_email_template('trial_ending_reminder', null, v_vars) t;

        if public.queue_notification_delivery(
          v_firm.id,
          'trial_ending_reminder',
          'email',
          v_billing_email,
          coalesce(v_subj, format('Your CounselOne trial ends in %s days', v_trial_days)),
          coalesce(v_body, format(E'Trial ends on %s.', v_trial.trial_ends_at::date)),
          'firm_subscription',
          v_firm.id,
          v_key || ':email',
          jsonb_build_object('to', v_billing_email, 'template_key', 'trial_ending_reminder')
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

grant execute on function public.platform_list_email_templates() to authenticated;
grant execute on function public.platform_upsert_email_template(text, text, text) to authenticated;
grant execute on function public.firm_list_client_email_templates(uuid) to authenticated;
grant execute on function public.firm_upsert_client_email_template(uuid, text, text, text) to authenticated;