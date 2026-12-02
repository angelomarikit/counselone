/**
 * Apply both production pg_cron jobs (billing daily + notification every 5 min).
 *   npm run ops:setup-production-cron
 */

import { spawnSync } from 'node:child_process'

function run(script) {
  console.log(`\n>> node scripts/${script}\n`)
  const r = spawnSync('node', [`scripts/${script}`], { stdio: 'inherit', shell: true })
  if (r.status !== 0) process.exit(r.status ?? 1)
}

run('setup-billing-edge-cron.mjs')
run('setup-notification-deliveries-cron.mjs')
console.log('\nProduction cron: billing (02:00 UTC) + notification deliveries (*/5).')