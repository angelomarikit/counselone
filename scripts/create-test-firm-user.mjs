/**
 * Creates a firm workspace test user (server-side only).
 *
 * Prerequisites:
 * - Migrations applied in Supabase
 * - Firm exists (TEST_FIRM_SLUG)
 * - SUPABASE_SERVICE_ROLE_KEY in .env.local
 *
 * Usage (PowerShell):
 *   $env:TEST_FIRM_USER_EMAIL="firm.user@counselone.test"
 *   $env:TEST_FIRM_USER_PASSWORD="CounselOne-Test-2026!"
 *   $env:TEST_FIRM_SLUG="angelo-marikit"
 *   npm run seed:firm-user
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
const email = (env.TEST_FIRM_USER_EMAIL || 'firm.user@counselone.test').toLowerCase().trim()
const password = env.TEST_FIRM_USER_PASSWORD
const firmSlug = (env.TEST_FIRM_SLUG || 'angelo-marikit').trim()
const roleCode = (env.TEST_FIRM_ROLE || 'managing_partner').trim()

if (!url) {
  console.error('Missing VITE_SUPABASE_URL in .env.local')
  process.exit(1)
}

if (!serviceKey || serviceKey === 'your-service-role-key') {
  console.error('Missing SUPABASE_SERVICE_ROLE_KEY in .env.local (see docs/UAT_TEST_ACCOUNTS.md)')
  process.exit(1)
}

if (!password || password.length < 8) {
  console.error('Set TEST_FIRM_USER_PASSWORD (min 8 characters) before running seed:firm-user')
  process.exit(1)
}

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const { data: firm, error: firmError } = await admin
  .from('firms')
  .select('id, name, slug')
  .eq('slug', firmSlug)
  .maybeSingle()

if (firmError || !firm) {
  console.error(`Firm slug "${firmSlug}" not found. Provision a firm first or fix TEST_FIRM_SLUG.`, firmError?.message)
  process.exit(1)
}

const { data: roleRow, error: roleError } = await admin
  .from('roles')
  .select('id')
  .eq('code', roleCode)
  .eq('is_system', true)
  .maybeSingle()

if (roleError || !roleRow) {
  console.error(`System role "${roleCode}" not found.`, roleError?.message)
  process.exit(1)
}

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
    user_metadata: { full_name: 'Firm UAT User' },
  })
  if (error) {
    console.error('Failed to create user:', error.message)
    process.exit(1)
  }
  userId = data.user.id
  console.log('Created auth user:', email)
}

const { error: profileError } = await admin
  .from('profiles')
  .update({ full_name: 'Firm UAT User', is_active: true })
  .eq('id', userId)

if (profileError) {
  console.warn('Profile update warning:', profileError.message)
}

const { data: membership, error: membershipError } = await admin
  .from('firm_memberships')
  .upsert(
    {
      firm_id: firm.id,
      user_id: userId,
      status: 'active',
      joined_at: new Date().toISOString(),
    },
    { onConflict: 'firm_id,user_id' },
  )
  .select('id')
  .single()

let membershipId = membership?.id

if (membershipError && !membershipId) {
  const { data: existingMembership, error: fetchErr } = await admin
    .from('firm_memberships')
    .select('id')
    .eq('firm_id', firm.id)
    .eq('user_id', userId)
    .maybeSingle()
  if (fetchErr || !existingMembership) {
    console.error('Failed to set firm_memberships:', membershipError?.message ?? fetchErr?.message)
    process.exit(1)
  }
  membershipId = existingMembership.id
  await admin
    .from('firm_memberships')
    .update({ status: 'active', joined_at: new Date().toISOString() })
    .eq('id', membershipId)
}

if (!membershipId) {
  console.error('Could not resolve membership id')
  process.exit(1)
}

const { error: mrError } = await admin.from('membership_roles').upsert(
  { membership_id: membershipId, role_id: roleRow.id, assigned_by: userId },
  { onConflict: 'membership_id,role_id' },
)

if (mrError) {
  console.error('Failed to set membership_roles:', mrError.message)
  process.exit(1)
}

const { data: isPa } = await admin.from('platform_admins').select('user_id').eq('user_id', userId).maybeSingle()
if (isPa) {
  console.warn('Note: this user is also in platform_admins — login will land on /platform. Remove from platform_admins for pure firm UAT.')
}

console.log(`
Firm workspace user ready.

  Sign in:  ${env.APP_BASE_URL || 'http://localhost:5173'}/login
  Email:    ${email}
  Password: (TEST_FIRM_USER_PASSWORD)
  Firm:     ${firm.name} (${firm.slug})
  Role:     ${roleCode}

After login: /app  →  workspace overview.
`)