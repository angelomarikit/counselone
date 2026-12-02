# Launch progress snapshot

**Last updated:** 2026-12-02  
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
| Deploy, env, UAT, runbook | 4% | ~98% |

**Top blockers:** Product owner signature + Auth SMTP in Dashboard (doc’d); not firm BIR.

**Completion index:** [SAAS_LAUNCH_COMPLETE.md](SAAS_LAUNCH_COMPLETE.md)

---

## Full firm billing + BIR — **~94%**

(Unchanged — separate track; not required to close SaaS platform launch.)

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