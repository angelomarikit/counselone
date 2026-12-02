/**
 * Check Resend / outbox: invoke delivery worker + list recent notification rows.
 *   npm run ops:check-email
 */

import { readFileSync, existsSync, writeFileSync, unlinkSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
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

if (!baseUrl || !serviceKey) {
  console.error('Need VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local')
  process.exit(1)
}

console.log('--- 1) Edge worker: process-notification-deliveries ---\n')
const flush = await fetch(`${baseUrl}/functions/v1/process-notification-deliveries`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', apikey: serviceKey },
  body: JSON.stringify({ limit: 50 }),
})
const flushJson = await flush.json().catch(() => ({}))
console.log('HTTP', flush.status)
console.log(JSON.stringify(flushJson, null, 2))

console.log('\n--- 2) Edge worker: process-billing-reminders (+ delivery) ---\n')
const billing = await fetch(`${baseUrl}/functions/v1/process-billing-reminders`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', apikey: serviceKey },
  body: '{}',
})
const billingJson = await billing.json().catch(() => ({}))
console.log('HTTP', billing.status)
console.log(JSON.stringify(billingJson, null, 2))

const admin = createClient(baseUrl, serviceKey)
const { data: rows, error } = await admin
  .from('notification_deliveries')
  .select('created_at, kind, channel, status, recipient_email, error_message, processed_at')
  .order('created_at', { ascending: false })
  .limit(15)

console.log('\n--- 3) Last 15 notification_deliveries (DB) ---\n')
if (error) {
  console.error(error.message)
} else if (!rows?.length) {
  console.log('(no rows yet — issue an invoice or wait for a reminder)')
} else {
  console.table(rows)
  const sent = rows.filter((r) => r.status === 'sent').length
  const pending = rows.filter((r) => r.status === 'pending').length
  const failed = rows.filter((r) => r.status === 'failed').length
  console.log(`In sample: sent=${sent} pending=${pending} failed=${failed}`)
}

console.log('\n--- 4) Resend dashboard (all sends, including invites) ---')
console.log('https://resend.com/emails — after Team → Invite or issue invoice.\n')
console.log('Invite emails bypass notification_deliveries; invoice/reminder rows show in step 3.')
process.exit(flush.ok ? 0 : 1)