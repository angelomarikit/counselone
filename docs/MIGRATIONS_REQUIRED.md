# Required Supabase migrations (SaaS production)

Apply in filename order on **every** Supabase project that hosts CounselOne production:

```bash
npx supabase link --project-ref <ref> --yes
npx supabase db push
```

## SaaS launch floor (minimum)

Through **`20261129130000_platform_notification_outbox.sql`**, including:

- `20261128120000_self_service_trial_registration.sql`
- `20261128140000_finance_phase2_overview_separation.sql`
- `20261128180000_manual_payment_phase2.sql`
- `20261128220000_billing_reminders_notifications.sql`
- `20261128230000_email_templates.sql`
- `20261128230100_fix_email_templates_null_firm_id.sql`
- `20261129100000_manual_payment_activation_finish.sql`
- `20261129130000_platform_notification_outbox.sql`

## Verify

| Check | SQL / UI |
|-------|----------|
| Manual payments | `platform_list_payment_submissions` exists |
| Reminders cron | `cron.job` → `counselone-billing-reminders-daily` |
| Outbox UI | Platform → Admin → Notification outbox loads |

Foundation (matters, documents, billing phases 1–8): see `supabase/migrations/` and [supabase/README.md](../supabase/README.md).