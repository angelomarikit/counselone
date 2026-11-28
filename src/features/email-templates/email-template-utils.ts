export const PLATFORM_EMAIL_TEMPLATE_FALLBACK: {
  template_key: string
  audience: string
  title: string
  description: string
  subject_template: string
  body_template: string
  variable_hints: string[]
}[] = [
  {
    template_key: 'client_invoice_payment_reminder',
    audience: 'client',
    title: 'Client invoice payment reminder',
    description: 'Sent to a client contact before their professional invoice is due.',
    subject_template: 'Payment reminder — invoice {{invoice_number}} due in {{days_before_due}} days',
    body_template:
      'Dear {{client_name}},\n\nThis is a friendly reminder that invoice {{invoice_number}} for {{currency}} {{balance}} is due on {{due_date}}.\n\nThank you.',
    variable_hints: ['client_name', 'invoice_number', 'currency', 'balance', 'due_date', 'days_before_due', 'firm_name'],
  },
  {
    template_key: 'client_invoice_issued',
    audience: 'client',
    title: 'Invoice issued',
    description: 'When a firm issues an invoice to a client.',
    subject_template: 'Invoice {{invoice_number}} from {{firm_name}}',
    body_template:
      'Dear {{client_name}},\n\nPlease find your invoice {{invoice_number}} for {{currency}} {{total}}, due {{due_date}}.\n\n{{firm_name}}',
    variable_hints: ['client_name', 'invoice_number', 'firm_name', 'currency', 'total', 'due_date'],
  },
  {
    template_key: 'saas_subscription_payment_reminder',
    audience: 'firm',
    title: 'CounselOne subscription payment reminder',
    description: 'Sent to the firm billing contact when a subscription invoice is due soon.',
    subject_template: 'CounselOne subscription payment due in {{days_before_due}} days — {{invoice_number}}',
    body_template:
      'Dear {{firm_name}},\n\nYour CounselOne subscription invoice {{invoice_number}} (PHP {{amount_php}}) is due on {{due_date}}.\n\nPay via Subscription settings in your workspace.',
    variable_hints: ['firm_name', 'invoice_number', 'amount_php', 'due_date', 'days_before_due'],
  },
  {
    template_key: 'trial_ending_reminder',
    audience: 'firm',
    title: 'Free trial ending',
    description: 'Sent to the firm billing contact before the trial ends.',
    subject_template: 'Your CounselOne trial ends in {{days_before_due}} days',
    body_template:
      'Your CounselOne free trial ends on {{trial_end_date}} ({{days_before_due}} days from now).\n\nOpen Subscription settings to activate your plan.',
    variable_hints: ['trial_end_date', 'days_before_due', 'firm_name'],
  },
  {
    template_key: 'team_invitation',
    audience: 'member',
    title: 'Team invitation',
    description: 'Sent when a firm invites a colleague.',
    subject_template: 'Invitation to join {{firm_name}} on CounselOne',
    body_template:
      'You have been invited to join {{firm_name}} on CounselOne.\n\nAccept your invitation: {{invite_link}}',
    variable_hints: ['firm_name', 'invite_link', 'invitee_email'],
  },
]

export function interpolateTemplate(template: string, vars: Record<string, string>) {
  let result = template
  for (const [key, value] of Object.entries(vars)) {
    result = result.replaceAll(`{{${key}}}`, value)
  }
  return result
}

export function sampleVarsForTemplate(templateKey: string): Record<string, string> {
  const common = {
    client_name: 'Meridian Holdings',
    invoice_number: 'INV-2026-0142',
    currency: 'PHP',
    balance: '45,000.00',
    total: '45,000.00',
    due_date: '2026-12-05',
    days_before_due: '3',
    firm_name: 'Your Law Firm',
    amount_php: '14,900.00',
    trial_end_date: '2026-12-10',
    invite_link: 'https://app.counselone.ph/invite/accept?token=…',
    invitee_email: 'lawyer@example.com',
  }
  if (templateKey === 'team_invitation') {
    return {
      firm_name: common.firm_name,
      invite_link: common.invite_link,
      invitee_email: common.invitee_email,
    }
  }
  return common
}

export function audienceLabel(audience: string) {
  if (audience === 'client') return 'To clients'
  if (audience === 'firm') return 'To firms'
  return 'To members'
}