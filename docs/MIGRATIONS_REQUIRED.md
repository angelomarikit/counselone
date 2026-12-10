# Required Supabase migrations (SaaS production)

Apply in filename order on **every** Supabase project that hosts CounselOne production:

```bash
npx supabase link --project-ref <ref> --yes
npx supabase db push
```

## SaaS launch floor (minimum)

Through **`20261129170000_firm_billing_bir_live.sql`** (includes SaaS payment fixes through **`20261129160000`**), including:

- `20261128120000_self_service_trial_registration.sql`
- `20261128140000_finance_phase2_overview_separation.sql`
- `20261128180000_manual_payment_phase2.sql`
- `20261128220000_billing_reminders_notifications.sql`
- `20261128230000_email_templates.sql`
- `20261128230100_fix_email_templates_null_firm_id.sql`
- `20261129100000_manual_payment_activation_finish.sql`
- `20261129130000_platform_notification_outbox.sql`
- `20261129140000_platform_xendit_toggle.sql`
- `20261129150000_payment_method_dedupe_archive.sql`
- `20261129160000_submit_payment_invoice_number_fix.sql`
- `20261129170000_firm_billing_bir_live.sql` — BIR profile, receivables/tax RPCs, live overview KPIs
- `20261129180000_firm_invoice_issue_notify_pdf.sql` — invoice PDF RPC, issue → client email outbox, trust ledger
- `20261129190000_firm_billing_finish.sql` — BIR invoice numbering, report RPCs, resend invoice email, SOA
- `20261129200000_firm_billing_live_reports_bir.sql` — live report RPCs, WHT register, BIR calendar/readiness/working papers
- `20261201120000_client_review_dec2026.sql` — manual invoice draft, draft VAT, retainer rollover months
- `20261201140000_notification_deliveries_service_role_grants.sql` — Edge worker can flush email outbox
- `20261202130000_service_role_public_grants.sql` — service_role grants on tables created after phase1
- `20261203120000_customer_comments_dec2026.sql` — matter RLS, multi-recipient invoice email, billing currency, retainer periods
- `20261203180000_firm_member_matters_contacts_access.sql` — any active member can create matters/contacts
- `20261205000000_matters_select_insert_returning_fix.sql` — fix matter create “permission” error on INSERT RETURNING
- `20261205120000_document_client_contact_matter_link.sql` — `documents.client_contact_id`, upload + `link_document_to_matter`
- `20261205140000_calendar_client_team.sql` — calendar `client_contact_id`, assignees, `list_client_calendar_events`
- `20261205180000_platform_email_template_test_send.sql` — `platform_preview_email_template` (admin test sends)
- `20261205190000_firm_plan_entitlements.sql` — `get_firm_plan_entitlements` (package / add-on gates)
- `20261205200000_invoice_document_bir_coalesce.sql` — invoice PDF RPC null-safe BIR fields
- `20261205210000_invoice_status_pending_enum.sql` — `invoice_status.pending` (billing statements)
- `20261205210100_billing_statement_pending_issue.sql` — (superseded by 052201 dual-doc flow if both applied)
- `20261205220000_invoice_status_statement_flow_enum.sql` — `pending_payment`, `statement_paid`
- `20261205220100_billing_statement_invoice_dual.sql` — BS/INV numbers, issue BS → mark paid → issue invoice
- `20261205230000_billing_statement_client_email.sql` — email clients on billing statement issue + resend
- `20261205230100_notification_kind_billing_statement.sql` — **required** enum value for BS email outbox (without this, issue/queue fails)
- `20261210140000_billing_statement_email_compose_attachment.sql` — compose/send billing email with PDF attachment payload
- `20261210150000_ensure_billing_statement_number.sql` — assign BILL ref on pending rows missing a number (compose/email/PDF)
- `20261210160000_preview_client_invoice_email.sql` — compose “client paid” email template preview
- `20261207100000_mark_paid_auto_issue_invoice.sql` — confirm client paid → auto-issue formal invoice (receipt)
- `20261209100000_retainer_balance_report_retainer_read.sql` — retainer report uses `retainer.read` + ledger hours
- `20261209120000_retrofit_legacy_invoice_to_billing_statement.sql` — assign billing ref to unpaid legacy `INV-only` rows
- `20261209140000_bill_inv_number_month_format.sql` — `BILL-YYYY-MM-NNNN` and `INV-YYYY-MM-NNNN` numbering

## Verify (email)

| Check | Command |
|-------|---------|
| Delivery worker | `npm run ops:notification-deliveries` → HTTP 200 |
| Notification cron | `cron.job` → `counselone-notification-deliveries` |

## Verify

| Check | SQL / UI |
|-------|----------|
| Manual payments | `platform_list_payment_submissions` exists |
| Reminders cron | `cron.job` → `counselone-billing-reminders-daily` |
| Outbox UI | Platform → Admin → Notification outbox loads |

Foundation (matters, documents, billing phases 1–8): see `supabase/migrations/` and [supabase/README.md](../supabase/README.md).