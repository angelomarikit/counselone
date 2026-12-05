# Email & subscription entitlements verification

Use this when validating that automated email and package gating match billing.

## Quick commands

| Check | Command |
|-------|---------|
| Workers + outbox sample | `npm run ops:check-email` |
| Template + trigger matrix | `npm run ops:verify-email` |
| Queue reminders only (no Resend) | `npm run ops:billing-reminders` |
| Platform inbox preview | Platform admin → **Email templates** → **Send test email** |

Deploy prerequisites: migrations through `20261205180000`, Edge functions `process-billing-reminders`, `process-notification-deliveries`, `send-email-template-test`, `flush-firm-pending-emails`, Resend secrets `RESEND_API_KEY` + `EMAIL_FROM`.

---

## Email templates (one-by-one)

| Template key | Who receives | When it fires | How to UAT |
|--------------|--------------|---------------|------------|
| `client_invoice_payment_reminder` | Client contact on invoice | Daily cron when `due_date = today + client_reminder_days_before` (default 3) | Create issued invoice due in 3 days with client email; run `npm run ops:billing-reminders` or wait for cron; confirm row in `notification_deliveries` then Resend |
| `saas_subscription_payment_reminder` | Firm billing contact | Daily cron when platform subscription invoice due in **3 days** | Platform finance: sent invoice with due date +3d; run billing reminders |
| `trial_ending_reminder` | Firm billing contact | Daily cron when `trial_ends_at = today + trial_reminder_days_before` | Trial firm with end date aligned; run billing reminders |
| `client_invoice_issued` | Invoice recipient contacts | On **issue invoice** (`firm_notify_client_invoice_issued`) | Issue invoice with recipient emails; `flush-firm-pending-emails` or notification worker |
| `team_invitation` | Invitee | **Team invite** (`send-invitation-email`) | Invite member; confirm in Resend (body is Edge HTML today; platform **test send** uses DB template for preview) |

Idempotency: each scheduled kind uses a unique `idempotency_key` per day — re-running the same date does not duplicate.

---

## Package & add-on entitlements (aligned with `marketing-pricing.ts`)

| Feature | Practice (`professional`) | Enterprise | Add-on |
|---------|---------------------------|------------|--------|
| Core workspace (matters, clients, docs, calendar, time, billing basics) | Yes | Yes | — |
| Practice groups | Locked | Yes | — |
| Firm governance | Locked | Yes | — |
| Financial reports hub (advanced) | Locked | Yes | — |
| Google / Outlook calendar sync | Yes | Yes | — |
| Extra document storage (future quota) | Base included | Base included | **Additional document storage** |

**Custom integrations** add-on is for bespoke business integrations beyond standard calendar sync.

**Billing lock:** When trial expired or `account_type = suspended_billing` and `billing_status ≠ active`, the workspace redirects to **Subscription & Plan** (except subscription/settings profile).

**Source of truth in DB:** `firm_subscription_profiles.subscription_plan`, `selected_addons` (set at registration and updated on subscription payment approval).

**App RPC:** `get_firm_plan_entitlements(p_firm_id)` — any active member.

---

## Billing statement email (`client_billing_statement_issued`)

1. Apply migrations `20261205230000` + **`20261205230100`** (adds `notification_kind` enum value — required or queue fails).
2. Issue BS from **Billing** (recipient dialog) → `npm run ops:check-email` should show `kind: client_billing_statement_issued` with `status: sent`.
3. Client contact must have email; primary client or `receives_invoices` contact person is auto-selected.

## Suggested owner walkthrough

1. Platform admin: send test email for each template from **Email templates**.
2. Firm on **Practice**: open Practice groups → see upgrade gate; subscribe as **Enterprise** (or platform edit plan) → module unlocks.
3. Without **Custom integrations** add-on: Settings → calendar connect shows add-on gate.
4. Let trial expire (or platform set suspended) → only subscription routes reachable.
5. Issue client invoice → client receives `client_invoice_issued` in inbox.