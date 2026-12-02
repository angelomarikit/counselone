/**
 * Copy email-related vars from .env.local → Supabase Edge secrets.
 * Uses --env-file so Windows does not mangle values with spaces or special chars.
 *
 *   npm run ops:push-email-secrets
 */

import { readFileSync, existsSync, writeFileSync, unlinkSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

function loadEnvLocal() {
  const path = '.env.local'
  if (!existsSync(path)) {
    console.error('Missing .env.local')
    process.exit(1)
  }
  return Object.fromEntries(
    readFileSync(path, 'utf8')
      .split('\n')
      .filter((line) => line && !line.startsWith('#'))
      .map((line) => {
        const i = line.indexOf('=')
        return [line.slice(0, i).trim(), line.slice(i + 1).trim().replace(/^["']|["']$/g, '')]
      })
      .filter(([k]) => k),
  )
}

const env = loadEnvLocal()
const resend = env.RESEND_API_KEY
const from = env.EMAIL_FROM
const baseRaw = env.APP_BASE_URL || env.VITE_APP_URL || env.VITE_SITE_URL
const base = baseRaw ? baseRaw.replace(/\/$/, '') : ''

const missing = []
if (!resend || resend === 'your-resend-api-key') missing.push('RESEND_API_KEY')
if (!from) missing.push('EMAIL_FROM')
if (!base) missing.push('APP_BASE_URL (or VITE_APP_URL)')

if (missing.length) {
  console.error('Set in .env.local:', missing.join(', '))
  process.exit(1)
}

const tmp = join(tmpdir(), `counselone-edge-secrets-${Date.now()}.env`)
const fileBody = [
  `RESEND_API_KEY=${resend}`,
  `EMAIL_FROM=${from}`,
  `APP_BASE_URL=${base}`,
  '',
].join('\n')
writeFileSync(tmp, fileBody, 'utf8')

try {
  console.log('Pushing RESEND_API_KEY, EMAIL_FROM, APP_BASE_URL via supabase secrets set --env-file …')
  const result = spawnSync(
    'npx',
    ['supabase', 'secrets', 'set', '--env-file', tmp, '--yes'],
    { stdio: 'inherit', shell: true, cwd: process.cwd() },
  )
  if (result.status !== 0) process.exit(result.status ?? 1)

  const list = spawnSync('npx', ['supabase', 'secrets', 'list', '-o', 'json'], {
    encoding: 'utf8',
    shell: true,
    cwd: process.cwd(),
  })
  const raw = list.stdout || ''
  const names = []
  try {
    const parsed = JSON.parse(raw)
    const rows = parsed.secrets ?? parsed
    if (Array.isArray(rows)) for (const s of rows) names.push(s.name)
  } catch {
    /* text output */
    for (const line of raw.split('\n')) {
      const m = line.match(/\b(RESEND_API_KEY|EMAIL_FROM|APP_BASE_URL)\b/)
      if (m) names.push(m[1])
    }
  }
  const need = ['RESEND_API_KEY', 'EMAIL_FROM']
  const absent = need.filter((k) => !names.includes(k))
  if (absent.length) {
    console.error('After push, still missing on remote:', absent.join(', '))
    console.error('Re-run this command or set them in Supabase Dashboard → Edge Functions → Secrets.')
    process.exit(1)
  }
  console.log('OK — RESEND_API_KEY and EMAIL_FROM are present on the linked project.')
} finally {
  try {
    unlinkSync(tmp)
  } catch {
    /* ignore */
  }
}