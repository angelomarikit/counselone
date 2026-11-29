/**
 * Ops: run SaaS billing/trial reminder scheduler once (service role RPC).
 * Same logic as Edge Function process-billing-reminders — does not send Resend email.
 *
 * Usage:
 *   npm run ops:billing-reminders
 *   npm run ops:billing-reminders -- 2026-11-29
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
const url = env.VITE_SUPABASE_URL || env.SUPABASE_URL
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY
const asOfArg = process.argv[2]

if (!url) {
  console.error('Missing VITE_SUPABASE_URL in .env.local')
  process.exit(1)
}

if (!serviceKey || serviceKey === 'your-service-role-key') {
  console.error('Missing SUPABASE_SERVICE_ROLE_KEY in .env.local (Dashboard → API → service_role)')
  process.exit(1)
}

if (asOfArg && !/^\d{4}-\d{2}-\d{2}$/.test(asOfArg)) {
  console.error('Optional date must be YYYY-MM-DD')
  process.exit(1)
}

const supabase = createClient(url, serviceKey)
const params = asOfArg ? { p_as_of: asOfArg } : {}

const { data, error } = await supabase.rpc('run_scheduled_billing_notifications', params)

if (error) {
  console.error('RPC failed:', error.message)
  process.exit(1)
}

console.log('run_scheduled_billing_notifications OK')
console.log(JSON.stringify(data, null, 2))