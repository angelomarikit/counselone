/**
 * Creates a platform admin test user (server-side only).
 *
 * Prerequisites:
 * - Migrations applied in Supabase
 * - SUPABASE_SERVICE_ROLE_KEY in .env.local (Dashboard → Project Settings → API → service_role)
 *
 * Usage:
 *   TEST_ADMIN_EMAIL=you@example.com TEST_ADMIN_PASSWORD='YourSecret8+' node scripts/create-test-admin.mjs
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
const email = (env.TEST_ADMIN_EMAIL || 'platform.admin@counselone.test').toLowerCase().trim()
const password = env.TEST_ADMIN_PASSWORD

if (!url) {
  console.error('Missing VITE_SUPABASE_URL in .env.local')
  process.exit(1)
}

if (!serviceKey || serviceKey === 'your-service-role-key') {
  console.error(`
Cannot create admin without a Supabase service role key.

1. Open Supabase Dashboard → Project Settings → API
2. Copy the "service_role" secret (never put this in frontend code)
3. Set in .env.local:
   SUPABASE_SERVICE_ROLE_KEY=your_actual_key

4. Re-run:
   node scripts/create-test-admin.mjs
`)
  process.exit(1)
}

if (!password || password.length < 8) {
  console.error(`
Set a password (min 8 characters) via TEST_ADMIN_PASSWORD, for example:

  PowerShell:
  $env:TEST_ADMIN_PASSWORD='YourSecureTestPassword1'
  node scripts/create-test-admin.mjs
`)
  process.exit(1)
}

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const { data: existing } = await admin.auth.admin.listUsers({ perPage: 1000 })
const found = existing?.users?.find((u) => u.email?.toLowerCase() === email)

let userId

if (found) {
  userId = found.id
  const { error: updateError } = await admin.auth.admin.updateUserById(userId, {
    password,
    email_confirm: true,
  })
  if (updateError) {
    console.error('Failed to update existing user:', updateError.message)
    process.exit(1)
  }
  console.log('Updated existing auth user:', email)
} else {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: 'Platform Test Admin' },
  })
  if (error) {
    console.error('Failed to create user:', error.message)
    process.exit(1)
  }
  userId = data.user.id
  console.log('Created auth user:', email)
}

const { error: paError } = await admin.from('platform_admins').upsert(
  { user_id: userId, notes: 'Created by scripts/create-test-admin.mjs' },
  { onConflict: 'user_id' },
)

if (paError) {
  console.error('Failed to set platform_admins (is migration 001 applied?):', paError.message)
  process.exit(1)
}

const { error: profileError } = await admin
  .from('profiles')
  .update({ full_name: 'Platform Test Admin', is_active: true })
  .eq('id', userId)

if (profileError) {
  console.warn('Profile update warning:', profileError.message)
}

console.log(`
Platform admin ready.

  Sign in:  ${env.APP_BASE_URL || 'http://localhost:5173'}/login
  Email:    ${email}
  Password: (value you set in TEST_ADMIN_PASSWORD)

After login, open: /platform  →  provision a firm workspace.
`)