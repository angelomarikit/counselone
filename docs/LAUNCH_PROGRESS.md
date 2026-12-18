# Launch progress snapshot

**Last updated:** 2026-12-18  
**How to score:** “Done” = production-ready (live DB, real data paths, deliverable email/filing where applicable), not UI-only or sample data.

Update this file when a material milestone lands (migrations applied, email live, finance wired off sample, etc.).

**User command `progress`:** Reply with the footer numbers below **plus** the section [Remaining to 100%](#remaining-to-100) (do not skip the gap detail).

---

## SaaS launch — **~98%** (production-ready **~94%**)

| Area | Wt | Done |
|------|-----|------|
| Marketing + self-service register/trial | 12% | ~98% |
| Post-trial firm workspace | 10% | ~90% |
| Subscription UX (plans, checkout, status, trial bar) | 12% | ~92% |
| Manual subscription payments (approve → active) | 15% | ~100% |
| Platform ops console | 12% | ~92% |
| **Migrations on production Supabase** | 10% | **~98%** |
| **Automated email delivery** | 12% | **~95%** (prod URL, cron, workers; owner inbox UAT optional attestation) |
| Reminders + email templates + cron | 5% | ~98% |
| Security / RBAC / platform vs firm separation | 8% | ~92% |
| Deploy, env, UAT, runbook | 4% | ~99% |

**Top blockers:** Vercel prod deploy of customer-comment UI; owner inbox UAT + LAUNCH_SIGNOFF; Auth SMTP in Dashboard (doc’d).

**Completion index:** [SAAS_LAUNCH_COMPLETE.md](SAAS_LAUNCH_COMPLETE.md)

---

## Full firm billing + BIR — **~94%**

Expense auto-approve (solo / MP / Firm Admin), unbilled delete, and manual billing expense checkboxes shipped in app + migration `20261217100000_expense_auto_approve_manual_billing.sql` (apply on Supabase for prod). **Client default hourly rate → draft billing** — contact save verifies `default_hourly_rate`; billing refetches on matter select; RPC refresh `20261218210000_refresh_client_billing_rpcs.sql` (push when ready; verify with `scripts/verify_client_hourly_rate.sql`).

---

## Combined (45% SaaS + 55% firm billing+BIR) — **~96%**

---

## Remaining to 100%

### SaaS launch

| Still missing | Notes |
|---------------|--------|
| **Owner attestation** | Name on [LAUNCH_SIGNOFF.md](LAUNCH_SIGNOFF.md); prod invoice + invite inbox check |
| **Vercel confirm** | `VITE_SITE_URL` on Production per [VERCEL_PRODUCTION_ENV.md](VERCEL_PRODUCTION_ENV.md) |
| **Auth password reset** | [RESEND_AUTH_SMTP.md](RESEND_AUTH_SMTP.md) — Supabase Dashboard SMTP |
| **Backups** | Supabase plan backups — owner |
| **Optional** | Calendar OAuth; platform operator expense module (deferred in sign-off) |

### Firm billing + BIR

See prior gap table — BIR e-filing, accountant sign-off, etc.

---

## Agent footer (copy format)

```
## Progress snapshot
- **SaaS launch:** ~98% (~94% production-ready)
- **Firm billing + BIR:** ~94%
- **Combined:** ~96%
- **Focus:** [one line]
```