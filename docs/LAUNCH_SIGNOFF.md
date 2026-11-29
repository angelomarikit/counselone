# SaaS launch sign-off

**Product:** CounselOne platform (trial → manual subscription → firm workspace)  
**Environment:** Vercel + Supabase (linked project)

## Completed (as of 2026-11-29)

| Item | Status |
|------|--------|
| Migrations through manual payment activation | Applied |
| Vercel live + Supabase linked | Yes |
| Manual payment approve → active (prod UAT) | Passed |
| Billing reminder Edge + pg_cron | Deployed |
| Platform finance overview/reports/invoices | Live RPCs |
| Pilot UX flags | `src/config/launch.ts` production defaults |
| Notification outbox (platform admin) | UI + migration `29130000` applied |

## Deferred (does not block manual-pay SaaS)

| Item | Owner action |
|------|----------------|
| Resend + customer domain | Configure when business email ready |
| Invite / forgot-password email | Enable with Resend |
| Platform operator expenses / BIR profile modules | External books until built |
| Firm client finance hub off sample | Separate track ([LAUNCH_PROGRESS.md](LAUNCH_PROGRESS.md)) |
| Calendar OAuth | Optional; configure Edge secrets when needed |

## Sign-off

| Role | Name | Date |
|------|------|------|
| Product owner | | |
| Engineering | | |

**Notes:**