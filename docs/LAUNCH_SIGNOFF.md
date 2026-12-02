# SaaS launch sign-off

**Product:** CounselOne platform (trial → manual subscription → firm workspace)  
**Production URL:** https://www.counselone.online  
**Backend:** Vercel + Supabase (`tmjoabfuwuwtehleayfw`)

## Engineering complete (2026-12-02)

| Item | Status |
|------|--------|
| Custom domain + marketing site | Live |
| Self-service trial + manual subscription payments | Live |
| Invite accept (`inviteOnboardingEnabled`) | Enabled |
| Resend (`contact.counselone.online`) + Edge workers + pg_cron | Live |
| `APP_BASE_URL` / runbooks / security checklist pass | [SAAS_LAUNCH_COMPLETE.md](SAAS_LAUNCH_COMPLETE.md) |
| Legal pages | Updated Dec 2, 2026 |
| Deferred (documented) | Platform operator expense/BIR modules, Calendar OAuth |

## Owner attestation (fill to reach 100% production-ready)

| Item | Done |
|------|------|
| Vercel Production env + redeploy | ☐ |
| Invoice email UAT on prod | ☐ |
| Invite email UAT on prod | ☐ |
| Supabase Auth SMTP (password reset) | ☐ [RESEND_AUTH_SMTP.md](RESEND_AUTH_SMTP.md) |
| Supabase backups enabled | ☐ |

## Sign-off

| Role | Name | Date |
|------|------|------|
| Product owner | | |
| Engineering | CounselOne engineering | 2026-12-02 |

**Notes:** SaaS launch scope excludes firm BIR e-filing and platform operator ledger modules.