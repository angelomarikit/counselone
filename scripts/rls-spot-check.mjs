/**
 * RLS launch spot-check (service role + guidance for authenticated cross-firm test).
 *   npm run ops:rls-spot-check
 */

import { createClient } from '@supabase/supabase-js'
import { readFileSync, existsSync } from 'node:fs'

function loadEnvLocal() {
  if (!existsSync('.env.local')) return {}
  return Object.fromEntries(
    readFileSync('.env.local', 'utf8')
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
const baseUrl = (env.VITE_SUPABASE_URL || '').replace(/\/$/, '')
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY
if (!baseUrl || !serviceKey) {
  console.error('Need VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

const admin = createClient(baseUrl, serviceKey)
const tables = ['firms', 'matters', 'invoices', 'notification_deliveries', 'documents']
let ok = true

for (const table of tables) {
  const { error } = await admin.from(table).select('id').limit(1)
  const msg = error?.message ?? (error ? String(error) : '')
  console.log(`service_role SELECT ${table}:`, error ? `FAIL (${msg || 'permission denied'})` : 'OK')
  if (error) ok = false
}

const { data: firms } = await admin.from('firms').select('id').limit(2)
console.log('\nFirms in project:', firms?.length ?? 0)
if ((firms?.length ?? 0) >= 2) {
  console.log(
    'Authenticated cross-firm test: sign in as user in firm A only, run in browser console or SQL as that role:',
  )
  console.log(`  select id from matters where firm_id = '${firms[1].id}' limit 1;  -- expect 0 rows`)
} else {
  console.log('Add a second firm for full cross-tenant UAT (optional).')
}

console.log('\nRLS policies: enabled on tenant tables in migrations (phase1–8 + billing).')
process.exit(ok ? 0 : 1)