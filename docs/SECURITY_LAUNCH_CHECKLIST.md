# Security & ops — launch checklist

**Production URL:** https://www.counselone.online  
**Last engineering pass:** 2026-12-01

Use before declaring SaaS production-ready.

## Access & secrets

- [x] Service role key only in `.env.local`, Supabase Edge secrets, and Vault — never in Vite or git (verified: `src/` uses `VITE_SUPABASE_*` only via `env.ts`)
- [x] RLS enabled on tenant tables (migrations enable RLS on firms, matters, documents, billing, notifications, etc.)
- [ ] **Spot-check:** cross-firm read denied in SQL Editor or UAT (manual — run before owner sign-off)
- [x] Platform admin RPCs gated with `is_platform_admin()` (payment ops, notification outbox, etc.)
- [x] `process-billing-reminders` / `process-notification-deliveries`: service-role `apikey` or `CRON_SECRET` (`isAuthorized` in Edge)

## Auth

- [x] Self-service register + trial (`20261128120000_self_service_trial_registration.sql`)
- [ ] **Supabase Auth → SMTP / custom Resend** for password recovery (invite + invoice use Resend Edge; Auth recovery still Dashboard config)

## Storage

- [x] Buckets defined: `firm-documents`, `firm-branding`, `platform-payment-proofs`, `platform-payment-qr`
- [x] RLS policies scope uploads by `firm_id` / platform admin (see phase3 + branding + manual payment migrations)
- [ ] **Spot-check:** upload as firm A, confirm firm B cannot read path (manual UAT optional)

## Application

- [ ] **Vercel Production** `VITE_*` matches [VERCEL_PRODUCTION_ENV.md](VERCEL_PRODUCTION_ENV.md) (owner confirms in Vercel UI)
- [x] Manual payment approve→active UAT on production (2026-11-29 sign-off; re-validate on `www.counselone.online` when convenient)
- [x] Edge cron + smoke: `npm run ops:invoke-billing-edge` → HTTP 200 + `delivery` (2026-12-01)
- [x] Notification delivery worker: `npm run ops:notification-deliveries` → HTTP 200, `errors: []` (2026-12-01)
- [x] `APP_BASE_URL` on Edge = `https://www.counselone.online` (`npm run ops:push-email-secrets`)

## Backups & recovery

- [ ] Supabase Dashboard → Database → Backups enabled (plan-dependent; **owner**)
- [x] RPO/RTO expectations documented in [LAUNCH_SIGNOFF.md](LAUNCH_SIGNOFF.md)

## Monitoring

- [ ] Review Edge Function logs after first pg_cron run post-launch (**owner**, day 1)
- [ ] Platform → Notification outbox + invoice `notification_deliveries` after first real client email (**owner**)

---

Sign-off: [LAUNCH_SIGNOFF.md](LAUNCH_SIGNOFF.md)