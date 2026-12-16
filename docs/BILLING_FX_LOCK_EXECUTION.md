# Billing FX lock — execution report

**Date:** 2026-12-16  
**Goal:** When billing is issued, lock the reference exchange rate and PHP (or firm-default) equivalent on that date so the client sees a fixed amount to pay; the rate must not change when markets move later.

## What was built

### Database (`20261216120000_billing_fx_lock.sql`)

| Column | Purpose |
|--------|---------|
| `invoices.billing_fx_quote_currency` | Reference currency at issue (e.g. PHP) |
| `invoices.billing_fx_rate` | Multiply invoice-currency amounts by this rate |
| `invoices.billing_fx_locked_on` | Date the rate was locked (`billing_statement_issued_at`) |

**RPCs**

- `issue_billing_statement` — accepts FX params; persists lock when invoice currency ≠ quote.
- `ensure_billing_statement_number` — same FX params when assigning BILL on pending rows (only if not already locked).
- `get_firm_invoice_document` — returns FX fields for PDF/email.

### Application

| Area | Behavior |
|------|----------|
| `billing-fx-lock.ts` | On issue, loads ECB rate for issue date (Frankfurter); optional firm USD→PHP fallback from settings. |
| `billing-transaction-api.ts` | Resolves FX and passes to RPC on **Issue billing** and **Assign BILL**. |
| Billing register | Shows `$696.94 / ₱…` from **stored** lock only (no live refresh on issued rows). |
| Billing PDF / HTML | “Equivalent (PHP)” row + locked rate footnote on billing statements. |
| Firm settings | USD→PHP field is **fallback only** if the rate API fails at issue time. |

## Client-visible rules

1. **Draft** — no lock; only native currency until issue.
2. **Issue billing** — rate fetched for **today’s date** (or `billing_statement_issued_at`); saved on invoice.
3. **After issue** — UI and PDF always use stored rate; ledger totals remain in invoice currency (e.g. USD).
4. **Legacy rows** — issued before migration have no lock; show single currency until re-issued (not automated).

## Deploy checklist

1. Apply migrations (in order):  
   `20261216100000_firm_usd_php_display_rate.sql` (optional fallback column)  
   `20261216120000_billing_fx_lock.sql`
2. Deploy frontend (Vercel).
3. Smoke test: USD matter → draft → issue billing → confirm dual amount on register and Billing PDF → reload page next day → amounts unchanged.

## Out of scope (this delivery)

- Editing or unlocking FX after issue.
- Backfilling FX on old invoices.
- Using locked PHP as the accounting ledger amount (still display/reference).
- Non-USD/PHP pairs beyond whatever Frankfurter supports at issue time.

## Files touched

- `supabase/migrations/20261216120000_billing_fx_lock.sql`
- `src/features/billing/billing-fx-lock.ts`
- `src/features/billing/billing-transaction-api.ts`
- `src/features/billing/billing-panel.tsx`
- `src/lib/billing-currency-display.tsx`
- `src/lib/fx-rates.ts` (`fetchFxRateOnDate`)
- `src/lib/client-document-pdf.ts`
- `src/features/finance/invoice-document.ts`
- `src/types/database.ts`