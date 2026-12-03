# Client review execution report (1 Dec 2026 PDF)

**Executed:** 2026-12-01  
**Scope:** Implement product/marketing items from client comments PDF; **email (Resend) excluded** per owner at first.

**Superseded for tracking:** Use [CUSTOMER_COMMENTS_CHECKLIST_DEC2026.md](CUSTOMER_COMMENTS_CHECKLIST_DEC2026.md) for the **3 Dec 2026 PPTX** (includes slides 13–22 not in the original table).

## Summary

| # | Client request | Status | Notes |
|---|----------------|--------|-------|
| 1 | Solo/small firm positioning + tagline | **Done** | Hero, modules copy, footer, wordmark tagline |
| 2 | Pricing aligned to packages | **Done** | Starter / Practice / Enterprise naming + list prices |
| 3 | Pilot first month ₱999 Practice, ₱1490 Enterprise until January | **Done** | `MARKETING_PILOT_LAUNCH` through 2027-01-31 in checkout math |
| 4 | Multiple billing contact persons (checkboxes on send) | **Not done** | Requires schema: matter billing contacts + issue UI |
| 5 | Edit / delete / modify client records | **Done** | Edit modal + archive on Contacts |
| 6 | Manual / fixed-fee billing (not only time) | **Done** | `create_draft_invoice_manual` + Billing UI |
| 7 | Retainer how-to + rollover months per client | **Partial** | UI + `rollover_months` column; **no monthly expiry engine** |
| 8 | Time timer + currency at billing + VAT toggle | **Done** | Timer component; currency off time form; VAT on manual draft + pre-issue |

## Deliverables

### Migration

- `supabase/migrations/20261201120000_client_review_dec2026.sql`
  - `create_draft_invoice_manual`
  - `update_draft_invoice_vat`
  - `retainer_agreements.rollover_months`
  - Updated `create_retainer_agreement(..., p_rollover_months)`

**Apply:** `supabase db push --remote`

### Frontend (key paths)

- Marketing: `marketing-wordmark.tsx`, `marketing-sections.tsx`, `marketing-header.tsx`, `marketing-footer.tsx`, `marketing-pricing-section.tsx`
- Pricing: `src/lib/marketing-pricing.ts`
- Contacts: `contacts-page.tsx`, `contact-create-modal.tsx`
- Billing: `billing-panel.tsx` (manual invoice, VAT checkbox)
- Time: `time-entry-timer.tsx`, `time-entries-panel.tsx`
- Retainers: `retainers-panel.tsx`

## Remaining (recommended next sprint)

1. **Multi-recipient invoices** — `invoice_notification_recipients` or matter contacts M:N; issue/resend UI checkboxes.
2. **Rollover month engine** — cron/RPC to expire unused hours per `rollover_months`; per-month buckets in UI.
3. **Platform subscription ↔ pilot PHP** — align `platform_subscription` / checkout capture with pilot amounts if not only marketing display.
4. **Essential/Starter** pilot price — client deck only named Practice + Enterprise; confirm if Starter needs pilot price.

## Verification

- Run `npm run build` after pull.
- UAT: landing copy, pricing calculator (Practice/Enterprise first-month lines), Contacts edit/archive, manual draft invoice, timer save, retainer create with rollover months.

## Email

Client invoice and auth email remain **outbox-only** until Resend is configured (unchanged).