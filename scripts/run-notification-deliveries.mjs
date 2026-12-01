/**
 * Flush pending notification_deliveries via deployed Edge Function.
 *   npm run ops:notification-deliveries
 */

import { readFileSync, existsSync } from 'node:fs'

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

const res = await fetch(`${baseUrl}/functions/v1/process-notification-deliveries`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    apikey: serviceKey,
  },
  body: JSON.stringify({ limit: 50 }),
})

const text = await res.text()
console.log('HTTP', res.status)
try {
  console.log(JSON.stringify(JSON.parse(text), null, 2))
} catch {
  console.log(text)
}
process.exit(res.ok ? 0 : 1)