/**
 * pg_cron → process-notification-deliveries Edge Function (every 5 minutes).
 * Deploy the function first, set RESEND_API_KEY + EMAIL_FROM in Edge secrets.
 *
 *   npm run ops:setup-notification-cron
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

if (!baseUrl || !serviceKey || serviceKey === 'your-service-role-key') {
  console.error('Need VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local')
  process.exit(1)
}

const sql = `
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'counselone_project_url') then
    perform vault.create_secret(
      '${sqlEscape(baseUrl)}',
      'counselone_project_url',
      'CounselOne Supabase project URL for Edge cron'
    );
  end if;
  if not exists (select 1 from vault.secrets where name = 'counselone_service_role_key') then
    perform vault.create_secret(
      '${sqlEscape(serviceKey)}',
      'counselone_service_role_key',
      'Service role key for notification delivery Edge invoke'
    );
  end if;
end $$;

do $$
declare
  v_job_id bigint;
begin
  select jobid into v_job_id from cron.job where jobname = 'counselone-notification-deliveries';
  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;
end $$;

select cron.schedule(
  'counselone-notification-deliveries',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'counselone_project_url')
      || '/functions/v1/process-notification-deliveries',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'counselone_service_role_key')
    ),
    body := '{"limit":25}'::jsonb
  ) as request_id;
  $$
);
`

const tmp = join(tmpdir(), `counselone-notification-cron-${Date.now()}.sql`)
writeFileSync(tmp, sql, 'utf8')

try {
  console.log('Scheduling notification delivery cron (every 5 min)…')
  execSync(`npx supabase db query --remote --yes -f "${tmp}"`, {
    stdio: 'inherit',
    cwd: process.cwd(),
  })
  console.log('Scheduled job: counselone-notification-deliveries')
} finally {
  try {
    unlinkSync(tmp)
  } catch {
    /* ignore */
  }
}