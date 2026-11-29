# SaaS manual payment — UAT checklist

**Status (2026-11-29):** Prod approve → active path **passed** (manual payment slice closed for launch).

Apply migration `20261129100000_manual_payment_activation_finish.sql` after earlier payment migrations.

## Platform admin

1. **Payment settings** — Enable at least one method; upload QR; save.
2. **Dashboard** — Note pending verification count (optional).

## Firm (managing partner)

1. **Settings → Subscription & Plan** — Start checkout; pick plan + billing cycle.
2. **Pay** — Copy amount/method; complete step 5 with proof upload; submit.
3. **Payment status** — Reference shows `pending_verification`; subscription shows pending payment.

## Platform admin — verify

1. **Finance → Payment verification** — Open submission; proof preview loads.
2. **Approve** — Confirm; firm `billing_status` becomes `active`; trial bar hides when applicable.
3. **Finance → Invoices** — Linked `CO-*` invoice marked paid.
4. **Finance → Payment history** — Status `approved`.

## Reject path

1. Reject with reason — firm can resubmit from subscription (no duplicate pending).

## Without email (current)

Activation does not depend on Resend. Customer communication is in-app status only until SMTP is configured.