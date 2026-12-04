/**
 * Email system checklist: templates in DB, workers, recent outbox.
 *   npm run ops:verify-email
 */

import { readFileSync, existsSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

function loadEnvLocal() {
  const path = '.env.local'
  if (!existsSync(path)) return {}
  return Object.fromEntries(
    readFileSync(path, 'utf8')
      .split('\n')
      .filter((line) => line && !line.startsWith('#'))
      .map((line) => {
        const i = line.indexOf('=')
        return [line.slice(0, i).trim(), line.slice(i + 1).trim()]
      })
      .filter(([k]) => k),
  )
}

const env = { ...loadEnvLocal(), ...process.env }
const baseUrl = (env.VITE_SUPABASE_URL || env.SUPABASE_URL || '').replace(/\/$/, '')
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY

const TEMPLATE_CHECKS = [
  {
    key: 'client_invoice_payment_reminder',
    channel: 'Scheduled cron',
    trigger: 'Invoice due in N days (firm billing notification settings)',
    worker: 'process-billing-reminders → notification_deliveries → Resend',
  },
  {
    key: 'saas_subscription_payment_reminder',
    channel: 'Scheduled cron',
    trigger: 'Platform subscription invoice due in 3 days',
    worker: 'process-billing-reminders',
  },
  {
    key: 'trial_ending_reminder',
    channel: 'Scheduled cron',
    trigger: 'Trial end date = today + trial_reminder_days_before',
    worker: 'process-billing-reminders',
  },
  {
    key: 'client_invoice_issued',
    channel: 'On issue',
    trigger: 'Issue firm invoice to client (firm_notify_client_invoice_issued)',
    worker: 'flush-firm-pending-emails or process-notification-deliveries',
  },
  {
    key: 'team_invitation',
    channel: 'On invite',
    trigger: 'Team invite / platform provision (send-invitation-email Edge Function)',
    worker: 'send-invitation-email (Resend direct; preview via platform template test send)',
  },
]

if (!baseUrl || !serviceKey) {
  console.error('Need VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local')
  process.exit(1)
}

const supabase = createClient(baseUrl, serviceKey)

console.log('# Email template checklist\n')
console.log('| Template | Status | Trigger |')
console.log('|----------|--------|---------|')

const { data: templates, error: tErr } = await supabase
  .from('email_templates')
  .select('template_key, subject_template, firm_id')
  .is('firm_id', null)

if (tErr) {
  console.error('email_templates query failed:', tErr.message)
  process.exit(1)
}

const byKey = new Map((templates ?? []).map((t) => [t.template_key, t]))

for (const row of TEMPLATE_CHECKS) {
  const found = byKey.get(row.key)
  const status = found ? 'OK (DB seed)' : 'MISSING'
  console.log(`| ${row.key} | ${status} | ${row.trigger} |`)
}

console.log('\n## Manual UAT (one per template)\n')
for (const row of TEMPLATE_CHECKS) {
  console.log(`- **${row.key}**: ${row.channel}. ${row.worker}.`)
}

console.log('\n## Worker smoke\n')
for (const [name, path] of [
  ['process-notification-deliveries', '/functions/v1/process-notification-deliveries'],
  ['process-billing-reminders', '/functions/v1/process-billing-reminders'],
]) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: serviceKey },
    body: JSON.stringify({ limit: 5 }),
  })
  const json = await res.json().catch(() => ({}))
  console.log(`${name}: HTTP ${res.status}`, JSON.stringify(json))
}

console.log('\n## Recent outbox (email)\n')
const { data: deliveries } = await supabase
  .from('notification_deliveries')
  .select('kind, status, recipient_email, subject, created_at')
  .eq('channel', 'email')
  .order('created_at', { ascending: false })
  .limit(10)

if (!deliveries?.length) {
  console.log('(no rows — issue an invoice or run billing reminders with matching due dates)')
} else {
  for (const d of deliveries) {
    console.log(`${d.created_at} [${d.status}] ${d.kind} → ${d.recipient_email}: ${d.subject?.slice(0, 60)}`)
  }
}

console.log('\nResend dashboard: https://resend.com/emails')