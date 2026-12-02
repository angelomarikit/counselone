# SaaS launch — completion checklist

**Production:** https://www.counselone.online  
**As of:** 2026-12-02

## Automated / engineering ✓

| Item | Command / doc |
|------|----------------|
| Edge email secrets | `npm run ops:push-email-secrets` |
| Delivery smoke | `npm run ops:check-email` |
| pg_cron | `npm run ops:setup-production-cron` |
| Migrations | `npx supabase db push` — through `20261201140000_notification_deliveries_service_role_grants.sql` |
| Invite accept route | `LAUNCH_CONFIG.inviteOnboardingEnabled: true` |
| Runbooks | [INFRASTRUCTURE_OPS.md](INFRASTRUCTURE_OPS.md), [VERCEL_PRODUCTION_ENV.md](VERCEL_PRODUCTION_ENV.md) |

## Owner sign-off (manual)

| Item | Action |
|------|--------|
| Vercel env | [VERCEL_PRODUCTION_ENV.md](VERCEL_PRODUCTION_ENV.md) → redeploy |
| Invoice email UAT | Billing → issue on prod |
| Invite email UAT | Team → invite on prod |
| Auth reset SMTP | [RESEND_AUTH_SMTP.md](RESEND_AUTH_SMTP.md) |
| Backups | Supabase Dashboard |
| Name on [LAUNCH_SIGNOFF.md](LAUNCH_SIGNOFF.md) | Product owner row |

## Explicitly not SaaS scope

- Platform operator expense / BIR modules (documented external)
- Firm client BIR e-filing ([LAUNCH_PROGRESS.md](LAUNCH_PROGRESS.md) firm track)
- Calendar OAuth (optional add-on)