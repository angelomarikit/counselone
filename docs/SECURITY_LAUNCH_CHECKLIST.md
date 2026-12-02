# Security & ops — launch checklist

**Production URL:** https://www.counselone.online  
**Last pass:** 2026-12-02

## Access & secrets

- [x] Service role key only in `.env.local`, Supabase Edge secrets, and Vault — never in Vite or git
- [x] RLS enabled on tenant tables (migrations)
- [x] `npm run ops:rls-spot-check` — service role table access OK
- [ ] **Optional:** authenticated cross-firm read test (2+ firms in project)
- [x] Platform admin RPCs gated with `is_platform_admin()`
- [x] Edge cron functions: service-role `apikey` / `CRON_SECRET`

## Auth

- [x] Self-service register + trial
- [x] Invite accept enabled in production build
- [ ] Supabase Auth SMTP for password reset — [RESEND_AUTH_SMTP.md](RESEND_AUTH_SMTP.md) (**Dashboard**)

## Storage

- [x] Buckets + RLS policies in migrations
- [ ] Optional upload cross-firm spot-check

## Application

- [ ] Vercel Production `VITE_*` — owner confirms [VERCEL_PRODUCTION_ENV.md](VERCEL_PRODUCTION_ENV.md)
- [x] Manual payment approve→active UAT (historical + prod URL documented)
- [x] Edge cron + `ops:check-email` HTTP 200
- [x] `APP_BASE_URL` on Edge

## Backups & recovery

- [ ] Supabase backups — owner (Dashboard)
- [x] RPO/RTO notes in [LAUNCH_SIGNOFF.md](LAUNCH_SIGNOFF.md)

## Monitoring

- [ ] Edge logs after first cron cycle — owner day 1
- [ ] First prod client email in Resend log — owner UAT

---

Sign-off: [LAUNCH_SIGNOFF.md](LAUNCH_SIGNOFF.md)