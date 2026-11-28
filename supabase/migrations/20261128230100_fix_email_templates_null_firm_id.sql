-- Fix email_templates when migration failed: composite PK (template_key, firm_id) disallows NULL firm_id for platform rows.

do $$
begin
  if exists (
    select 1
    from information_schema.tables
    where table_schema = 'public' and table_name = 'email_templates'
  ) then
    if exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'email_templates'
        and column_name = 'id'
    ) then
      return;
    end if;

    alter table public.email_templates drop constraint if exists email_templates_pkey;

    alter table public.email_templates add column if not exists id uuid default gen_random_uuid();
    update public.email_templates set id = gen_random_uuid() where id is null;
    alter table public.email_templates alter column id set not null;
    alter table public.email_templates add primary key (id);

    create unique index if not exists email_templates_platform_key_idx
      on public.email_templates (template_key)
      where firm_id is null;

    create unique index if not exists email_templates_firm_override_idx
      on public.email_templates (template_key, firm_id)
      where firm_id is not null;
  end if;
end;
$$;

insert into public.email_templates (
  template_key, firm_id, audience, title, description, subject_template, body_template, variable_hints, sort_order
)
select
  v.template_key,
  v.firm_id,
  v.audience,
  v.title,
  v.description,
  v.subject_template,
  v.body_template,
  v.variable_hints,
  v.sort_order
from (values
  (
    'client_invoice_payment_reminder',
    null::uuid,
    'client',
    'Client invoice payment reminder',
    'Sent to a client contact before their professional invoice is due (scheduled reminders).',
    'Payment reminder — invoice {{invoice_number}} due in {{days_before_due}} days',
    E'Dear {{client_name}},\n\nThis is a friendly reminder that invoice {{invoice_number}} for {{currency}} {{balance}} is due on {{due_date}}.\n\nThank you.',
    array['client_name', 'invoice_number', 'currency', 'balance', 'due_date', 'days_before_due']::text[],
    10
  ),
  (
    'client_invoice_issued',
    null::uuid,
    'client',
    'Invoice issued (preview)',
    'When a firm issues an invoice to a client — wire when outbound email is enabled.',
    'Invoice {{invoice_number}} from {{firm_name}}',
    E'Dear {{client_name}},\n\nPlease find your invoice {{invoice_number}} for {{currency}} {{total}}, due {{due_date}}.\n\n{{firm_name}}',
    array['client_name', 'invoice_number', 'firm_name', 'currency', 'total', 'due_date']::text[],
    20
  ),
  (
    'saas_subscription_payment_reminder',
    null::uuid,
    'firm',
    'CounselOne subscription payment reminder',
    'Sent to the firm billing contact when a platform subscription invoice is due soon.',
    'CounselOne subscription payment due in {{days_before_due}} days — {{invoice_number}}',
    E'Dear {{firm_name}},\n\nYour CounselOne subscription invoice {{invoice_number}} (PHP {{amount_php}}) is due on {{due_date}}.\n\nPay via Subscription settings in your workspace.',
    array['firm_name', 'invoice_number', 'amount_php', 'due_date', 'days_before_due']::text[],
    30
  ),
  (
    'trial_ending_reminder',
    null::uuid,
    'firm',
    'Free trial ending',
    'Sent to the firm billing contact before the CounselOne trial ends.',
    'Your CounselOne trial ends in {{days_before_due}} days',
    E'Your CounselOne free trial ends on {{trial_end_date}} ({{days_before_due}} days from now).\n\nOpen Subscription settings to activate your plan.',
    array['trial_end_date', 'days_before_due', 'firm_name']::text[],
    40
  ),
  (
    'team_invitation',
    null::uuid,
    'member',
    'Team invitation',
    'Sent when a firm invites a colleague (after Resend is connected).',
    'Invitation to join {{firm_name}} on CounselOne',
    E'You have been invited to join {{firm_name}} on CounselOne.\n\nAccept your invitation: {{invite_link}}',
    array['firm_name', 'invite_link', 'invitee_email']::text[],
    50
  )
) as v(template_key, firm_id, audience, title, description, subject_template, body_template, variable_hints, sort_order)
where not exists (
  select 1 from public.email_templates t where t.template_key = v.template_key and t.firm_id is null
);