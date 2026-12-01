# Launch progress snapshot

**Last updated:** 2026-12-01  
**How to score:** “Done” = production-ready (live DB, real data paths, deliverable email/filing where applicable), not UI-only or sample data.

Update this file when a material milestone lands (migrations applied, email live, finance wired off sample, etc.).

**User command `progress`:** Reply with the footer numbers below **plus** the section [Remaining to 100%](#remaining-to-100) (do not skip the gap detail).

---

## SaaS launch — **~83%** (production-ready **~73%**)

| Area | Wt | Done |
|------|-----|------|
| Marketing + self-service register/trial | 12% | ~95% |
| Post-trial firm workspace | 10% | ~75% |
| Subscription UX (plans, checkout, status, trial bar) | 12% | ~85% |
| Manual subscription payments (approve → active) | 15% | ~100% |
| Platform ops console | 12% | ~88% |
| **Migrations on production Supabase** | 10% | **~95%** |
| **Automated email delivery** | 12% | **~70%** (worker in repo; prod deploy + secrets pending — see smoke 2026-12-01) |
| Reminders + email templates + cron | 5% | ~95% |
| Security / RBAC / platform vs firm separation | 8% | ~80% |
| Deploy, env, UAT, runbook | 4% | ~92% |

**Top blockers:** Deploy `process-notification-deliveries` + redeploy billing/invite workers + Edge secrets · BIR (separate track).

---

## Full firm billing + BIR — **~94%**

| Area | Wt | Done |
|------|-----|------|
| Time → draft invoice | 15% | ~92% |
| Issue invoice / numbering | 12% | ~93% |
| Payments + allocation | 12% | ~90% |
| **Firm Finance hub (sample → live)** | 15% | **~96%** |
| Expenses → billing | 8% | ~88% |
| Trust / retainers | 8% | ~92% |
| Client PDF + email | 10% | ~90% (outbox + flush paths; prod worker not fully deployed) |
| Financial reports (live) | 8% | ~95% |
| **BIR registration profile (live)** | 6% | **~95%** |
| **BIR forms / filing readiness** | 6% | **~55%** |

**Top blockers:** Resend delivery (email only) · BIR e-filing still manual · accountant sign-off on working papers.

---

## Combined (45% SaaS + 55% firm billing+BIR) — **~83%**

---

## Remaining to 100%

Use this list when the owner says **`progress`** (in addition to the footer).

### SaaS launch (to **100%** feature + **100%** production-ready)

| Still missing | Notes |
|---------------|--------|
| **Email delivery live** | Resend domain verified ✓; deploy 4 Edge functions + `RESEND_API_KEY`, `EMAIL_FROM`, `APP_BASE_URL`; cron `npm run ops:setup-notification-cron` |
| **Marketing** | Final commercial pricing sign-off in `marketing-pricing.ts` / legal pages |
| **Workspace** | Calendar OAuth optional; ongoing matter/doc polish |
| **Platform ops** | Operator expense ledger + BIR profile modules (honest “coming soon” until built) |
| **Migrations** | Keep preview/staging on same revision as prod ([MIGRATIONS_REQUIRED.md](MIGRATIONS_REQUIRED.md)) |
| **Security sign-off** | Complete [SECURITY_LAUNCH_CHECKLIST.md](SECURITY_LAUNCH_CHECKLIST.md) + [LAUNCH_SIGNOFF.md](LAUNCH_SIGNOFF.md) |

**Production-ready gap (why ~62% not ~76%):** email not deliverable; some platform/firm paths still sample or unproven at scale; no formal launch sign-off doc.

### Firm billing + BIR (to **100%**)

| Still missing | Notes |
|---------------|--------|
| **Finance hub live** | All firm report tiles wired to ledger RPCs (empty until data exists) |
| **Issue → PDF → client email** | PDF + outbox ✓; `flush-firm-pending-emails` + `process-notification-deliveries` need prod deploy |
| **Payments** | History, unallocated, recon summary; WHT 2307 register (manual entries) |
| **Expenses / cashbook** | Unbilled summary + Billing path; cashbook polish |
| **Trust & retainers** | Retainers/trust live; firm-wide ledger RPC |
| **BIR profile** | Save in Finance → Tax (`20261129170000`) |
| **BIR forms / filing** | Working papers only; e-filing blocked until counsel sign-off |

### Combined product (to **~100%** combined)

- Close **SaaS** email + ops sign-off while **firm billing** moves finance + BIR off sample in parallel.
- Clear separation stays: **platform** = CounselOne subscription; **firm** = client professional billing.

---

## Agent footer (copy format)

**Every substantive reply** — compact footer only:

```
## Progress snapshot
- **SaaS launch:** ~83% (~73% production-ready)
- **Firm billing + BIR:** ~94%
- **Combined:** ~83%
- **Focus:** [one line]
```

**When the user says `progress`** — footer **plus** full [Remaining to 100%](#remaining-to-100) tables above (SaaS, firm billing, combined summary).

Refresh percentages and gap rows in this doc when milestones change; keep the rule file footer in sync.