# SaaS launch sign-off

**Product:** CounselOne platform (trial → manual subscription → firm workspace)  
**Production URL:** https://www.counselone.online  
**Backend:** Vercel + Supabase (`tmjoabfuwuwtehleayfw`)

## Completed (engineering — 2026-12-01)

| Item | Status |
|------|--------|
| Migrations through client review + notification delivery grants | Applied on linked prod |
| Vercel live + custom domain | `www.counselone.online` |
| Manual payment approve → active | Passed (2026-11-29; prod URL above) |
| Resend domain | `contact.counselone.online` verified |
| Edge email secrets | `RESEND_API_KEY`, `EMAIL_FROM`, `APP_BASE_URL` (push via `ops:push-email-secrets`) |
| Workers deployed | `process-notification-deliveries`, `flush-firm-pending-emails`, `process-billing-reminders`, `send-invitation-email` |
| Email smoke | `ops:notification-deliveries` / `ops:invoke-billing-edge` → HTTP 200 (2026-12-01) |
| pg_cron | `counselone-billing-reminders-daily` (02:00 UTC); `counselone-notification-deliveries` (*/5) — apply via `ops:setup-billing-cron` + `ops:setup-notification-cron` |
| Platform finance / notification outbox | Live RPCs + admin UI |
| Security checklist | [SECURITY_LAUNCH_CHECKLIST.md](SECURITY_LAUNCH_CHECKLIST.md) (engineering items ticked) |
| Production env doc | [VERCEL_PRODUCTION_ENV.md](VERCEL_PRODUCTION_ENV.md) |

## UAT still needed (product owner)

| Item | How to verify |
|------|----------------|
| **Client invoice email** | Billing → issue to contact with real email → inbox + Resend log |
| **Team invite email** | Team → invite → link host is `www.counselone.online` → inbox |
| **Vercel env** | Production `VITE_SITE_URL` + Supabase keys per env doc → redeploy |
| **Cross-firm RLS spot-check** | Optional SQL/UAT per security checklist |
| **Supabase backups** | Dashboard → enable per plan |

## Deferred (documented, not blocking manual-pay SaaS)

| Item | Notes |
|------|--------|
| Auth password-recovery via Resend | Configure Supabase Auth SMTP or template when required |
| Platform operator expenses / BIR modules | External or “coming soon” |
| Calendar OAuth | Optional; Edge secrets when product sells it |
| Firm BIR e-filing | Firm billing track ([LAUNCH_PROGRESS.md](LAUNCH_PROGRESS.md)) |

## Backups & RPO (placeholder — owner to confirm)

| | |
|--|--|
| **Backup** | Supabase automatic backups (tier-dependent) |
| **RPO** | Per Supabase plan (typically daily on Pro+) |
| **RTO** | Restore via Supabase support/dashboard; document firm communication if outage |

## Sign-off

| Role | Name | Date |
|------|------|------|
| Product owner | | |
| Engineering | *(automated ops + docs 2026-12-01)* | 2026-12-01 |

**Notes:** Redeploy `send-invitation-email` after `APP_BASE_URL` slash normalization. Run `npm run ops:push-email-secrets` whenever `.env.local` email vars change.