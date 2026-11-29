# Security & ops — launch checklist

Use before declaring SaaS production-ready (email may still be deferred).

## Access & secrets

- [ ] Service role key only in `.env.local`, Supabase Edge secrets, and Vault — never in Vite or git
- [ ] RLS enabled on all tenant tables; spot-check cross-firm reads denied
- [ ] Platform admin table limited to operator accounts
- [ ] `CRON_SECRET` or service-role-only auth on `process-billing-reminders`

## Auth

- [ ] Supabase Auth: sign-up policy matches product (self-service register vs invite-only)
- [ ] Password policy and recovery templates configured when email is live

## Storage

- [ ] Buckets: `firm-documents`, `firm-branding`, `platform-payment-proofs`, `platform-payment-qr`
- [ ] Upload paths scoped by `firm_id` in RLS policies

## Application

- [ ] Vercel Production `VITE_*` points at correct Supabase project
- [ ] Manual payment approve→active UAT on production URL
- [ ] Edge cron deployed; `npm run ops:invoke-billing-edge` returns 200

## Backups & recovery

- [ ] Supabase Dashboard → Database → Backups enabled (plan-dependent)
- [ ] Document restore drill: note RPO/RTO expectations in [LAUNCH_SIGNOFF.md](LAUNCH_SIGNOFF.md)

## Monitoring

- [ ] Review Edge Function logs after first cron run
- [ ] Platform → Notification outbox shows expected pending/sent rows

Sign-off: [LAUNCH_SIGNOFF.md](LAUNCH_SIGNOFF.md)