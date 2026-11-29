# Launch progress snapshot

**Last updated:** 2026-11-29  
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
| **Automated email delivery** | 12% | **~25%** |
| Reminders + email templates + cron | 5% | ~95% |
| Security / RBAC / platform vs firm separation | 8% | ~80% |
| Deploy, env, UAT, runbook | 4% | ~92% |

**Top blockers:** Resend / customer domain (email) · firm client finance off sample (separate track) · BIR (separate track).

---

## Full firm billing + BIR — **~58%**

| Area | Wt | Done |
|------|-----|------|
| Time → draft invoice | 15% | ~75% |
| Issue invoice / numbering | 12% | ~70% |
| Payments + allocation | 12% | ~70% |
| **Firm Finance hub (sample → live)** | 15% | **~65%** |
| Expenses → billing | 8% | ~55% |
| Trust / retainers | 8% | ~60% |
| Client PDF + email | 10% | ~30% |
| Financial reports (live) | 8% | ~35% |
| **BIR registration profile (live)** | 6% | **~75%** |
| **BIR forms / filing readiness** | 6% | **~15%** |

**Top blockers:** client invoice PDF + email on issue · BIR e-filing still gated · reports hub partly catalog-only.

---

## Combined (45% SaaS + 55% firm billing+BIR) — **~67%**

---

## Remaining to 100%

Use this list when the owner says **`progress`** (in addition to the footer).

### SaaS launch (to **100%** feature + **100%** production-ready)

| Still missing | Notes |
|---------------|--------|
| **Email delivery live** | Resend + customer domain; flush pending outbox rows; invite/forgot-password |
| **Marketing** | Final commercial pricing sign-off in `marketing-pricing.ts` / legal pages |
| **Workspace** | Calendar OAuth optional; ongoing matter/doc polish |
| **Platform ops** | Operator expense ledger + BIR profile modules (honest “coming soon” until built) |
| **Migrations** | Keep preview/staging on same revision as prod ([MIGRATIONS_REQUIRED.md](MIGRATIONS_REQUIRED.md)) |
| **Security sign-off** | Complete [SECURITY_LAUNCH_CHECKLIST.md](SECURITY_LAUNCH_CHECKLIST.md) + [LAUNCH_SIGNOFF.md](LAUNCH_SIGNOFF.md) |

**Production-ready gap (why ~62% not ~76%):** email not deliverable; some platform/firm paths still sample or unproven at scale; no formal launch sign-off doc.

### Firm billing + BIR (to **100%**)

| Still missing | Notes |
|---------------|--------|
| **Finance hub live** | Invoices, AR, payments, overview, tax KPIs on RPCs; reports catalog still partial |
| **Issue → PDF → client email** | Professional invoice PDF; send on issue with firm templates |
| **Payments** | Live allocation in Billing + Finance Payments; WHT/recon tabs TBD |
| **Expenses / cashbook** | Billable path to invoice |
| **Trust & retainers** | Live retainers/trust panels; ledger tab still thin |
| **BIR profile** | `firm_bir_profiles` + save in Finance → Tax |
| **BIR forms / filing** | Gated until counsel approves rules; no mock filing as “live” |

### Combined product (to **~100%** combined)

- Close **SaaS** email + ops sign-off while **firm billing** moves finance + BIR off sample in parallel.
- Clear separation stays: **platform** = CounselOne subscription; **firm** = client professional billing.

---

## Agent footer (copy format)

**Every substantive reply** — compact footer only:

```
## Progress snapshot
- **SaaS launch:** ~83% (~73% production-ready)
- **Firm billing + BIR:** ~58%
- **Combined:** ~67%
- **Focus:** [one line]
```

**When the user says `progress`** — footer **plus** full [Remaining to 100%](#remaining-to-100) tables above (SaaS, firm billing, combined summary).

Refresh percentages and gap rows in this doc when milestones change; keep the rule file footer in sync.