/**
 * One-time (re-runnable): Vault secrets + pg_cron → process-billing-reminders Edge Function.
 * Uses linked Supabase project only (.env.local service role — not committed).
 *
 *   npm run ops:setup-billing-cron
 */

import { readFileSync, existsSync, writeFileSync, unlinkSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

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

function sqlEscape(value) {
  return value.replace(/'/g, "''")
}

const env = { ...loadEnvLocal(), ...process.env }
const baseUrl = (env.VITE_SUPABASE_URL || env.SUPABASE_URL || '').replace(/\/$/, '')
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY

if (!baseUrl) {
  console.error('Missing VITE_SUPABASE_URL in .env.local')
  process.exit(1)
}
if (!serviceKey || serviceKey === 'your-service-role-key') {
  console.error('Missing SUPABASE_SERVICE_ROLE_KEY in .env.local')
  process.exit(1)
}

const sql = `
-- CounselOne: daily billing/trial reminders via Edge Function (pg_cron + pg_net)
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

do $$
begin
  if not exists (
    select 1 from vault.secrets where name = 'counselone_project_url'
  ) then
    perform vault.create_secret(
      '${sqlEscape(baseUrl)}',
      'counselone_project_url',
      'CounselOne Supabase project URL for Edge cron'
    );
  end if;
  if not exists (
    select 1 from vault.secrets where name = 'counselone_service_role_key'
  ) then
    perform vault.create_secret(
      '${sqlEscape(serviceKey)}',
      'counselone_service_role_key',
      'Service role key for billing reminder Edge invoke'
    );
  end if;
end $$;

do $$
declare
  v_job_id bigint;
begin
  select jobid into v_job_id from cron.job where jobname = 'counselone-billing-reminders-daily';
  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;
end $$;

select cron.schedule(
  'counselone-billing-reminders-daily',
  '0 2 * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'counselone_project_url')
      || '/functions/v1/process-billing-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'counselone_service_role_key')
    ),
    body := '{}'::jsonb
  ) as request_id;
  $$
);
`

const tmp = join(tmpdir(), `counselone-billing-cron-${Date.now()}.sql`)
writeFileSync(tmp, sql, 'utf8')

try {
  console.log('Applying Vault + pg_cron on linked Supabase project…')
  execSync(`npx supabase db query --remote --yes -f "${tmp}"`, {
    stdio: 'inherit',
    cwd: process.cwd(),
  })
  console.log('Scheduled job: counselone-billing-reminders-daily (02:00 UTC daily)')
} finally {
  try {
    unlinkSync(tmp)
  } catch {
    /* ignore */
  }
}