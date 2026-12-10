# Infrastructure & ops — SaaS launch runbook

CounselOne production shape: **Vercel** (SPA) + **Supabase** (Postgres, Auth, Storage, Edge Functions). Manual subscription payments and billing reminders are live in the database; email delivery stays deferred until the customer domain and Resend are ready.

---

## Status: Vercel live + Supabase linked

If production already uses the same Supabase project as `supabase link`:

1. **Vercel → Settings → Environment Variables** — `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` must match that project (Production scope). Redeploy after any change.
2. **`VITE_SITE_URL`** — `https://www.counselone.online` (see [VERCEL_PRODUCTION_ENV.md](VERCEL_PRODUCTION_ENV.md)).
3. **Scheduler** — deployed + `pg_cron` job `counselone-billing-reminders-daily` (02:00 UTC). Re-apply: `npm run ops:setup-billing-cron`. Smoke: `npm run ops:invoke-billing-edge` or `npm run ops:billing-reminders` (RPC).
4. **Smoke on prod URL** — `/login`, platform admin, one firm workspace (not only localhost).

---

## 1. Environments

| Layer | Dev | Production |
|--------|-----|------------|
| App | `npm run dev` (Vite) | Vercel project → `main` deploy |
| API / DB | Supabase project (linked via CLI or manual) | Same or dedicated prod project |
| Secrets | `.env.local` (never commit) | Vercel env + Supabase Edge secrets |

**Client env (Vercel + `.env.local`):**

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_SITE_URL` — production app URL (Open Graph / absolute links at build)

**Server-only (Supabase Edge / local scripts — not in Vite):**

- `SUPABASE_SERVICE_ROLE_KEY`
- `CRON_SECRET` — protects `process-billing-reminders` HTTP calls
- `RESEND_API_KEY`, `EMAIL_FROM`, `APP_BASE_URL` — when email goes live
- Calendar: `CALENDAR_OAUTH_*`, provider client IDs/secrets (optional feature)

See [`.env.example`](../.env.example).

---

## 2. Database migrations

Migrations under `supabase/migrations/` are **ordered by filename**. Apply all pending files before relying on SaaS billing or reminders.

**SaaS billing minimum (through manual payment activation):**

- `20261128120000_self_service_trial_registration.sql`
- `20261128140000_finance_phase2_overview_separation.sql`
- `20261128180000_manual_payment_phase2.sql`
- `20261128220000_billing_reminders_notifications.sql`
- `20261128230000_email_templates.sql`
- `20261128230100_fix_email_templates_null_firm_id.sql`
- `20261129100000_manual_payment_activation_finish.sql`
- `20261129130000_platform_notification_outbox.sql`

```bash
supabase link --project-ref <ref>
supabase db push
```

After push: confirm in SQL Editor that `platform_list_payment_submissions` exists and `firm_get_payment_submission` returns `jsonb`.

Legacy foundation: see [supabase/README.md](../supabase/README.md) for Phase 1 ordering if starting from an old project.

---

## 3. Vercel deployment

1. Import Git repo; framework **Vite**; build `npm run build`; output `dist`.
2. Set **Production** env vars (`VITE_*` only for client).
3. `vercel.json` SPA rewrite is already configured.
4. Post-deploy smoke:
   - `/` marketing loads
   - `/login` loads
   - Authenticated `/platform` and `/app/:firmId` with a test user

---

## 4. Supabase Auth & platform admin

1. **Auth providers** — Email; configure confirm/sign-up policy for self-service trial vs invite-only (`src/config/auth-pilot.ts`).
2. **Bootstrap admin** — `npm run seed:admin` (see [TEST_ADMIN_SETUP.md](TEST_ADMIN_SETUP.md)) or:

   ```sql
   insert into platform_admins (user_id) values ('<auth.users id>');
   ```

3. **Platform payment methods** — Enable at least one method and QR before firm checkout UAT ([SAAS_MANUAL_PAYMENT_UAT.md](SAAS_MANUAL_PAYMENT_UAT.md)).

---

## 5. Storage buckets (verify in Dashboard → Storage)

| Bucket | Purpose |
|--------|---------|
| `firm-documents` | Matter documents |
| `firm-branding` | Logos (may be public read) |
| `platform-payment-proofs` | Firm proof uploads |
| `platform-payment-qr` | Admin payment QR images |

If a bucket is missing, re-apply the migration that creates it or create manually with the same id and RLS policies from that migration.

---

## 6. Edge functions

| Function | When | JWT |
|----------|------|-----|
| `send-billing-statement-email` | Billing compose → Resend with PDF | JWT (authenticated firm user) |
| `flush-firm-pending-emails` | After other outbox queues | JWT |
| `process-notification-deliveries` | Cron / ops flush | `verify_jwt = false` |
| `process-billing-reminders` | Daily cron | `verify_jwt = false` (use `CRON_SECRET`) |
| `send-invitation-email` | After Resend configured | per `config.toml` |
| `calendar-oauth-*`, `calendar-sync` | Calendar feature | see calendar migration docs |

**Deploy + schedule (CounselOne project):**

```bash
npx supabase link --project-ref <your-ref> --yes
npx supabase functions deploy process-billing-reminders --use-api --yes
npm run ops:setup-billing-cron   # Vault + pg_cron → Edge (uses .env.local service role once)
npm run ops:invoke-billing-edge  # smoke test
```

Cron expression: `0 2 * * *` (**02:00 UTC** daily ≈ 10:00 PH time). Optional external cron can use header `x-cron-secret` if `CRON_SECRET` is set on the function.

**Manual / UAT without waiting for cron:**

```bash
npm run ops:billing-reminders
# Optional as-of date (YYYY-MM-DD):
npm run ops:billing-reminders -- 2026-11-29
```

Uses `SUPABASE_SERVICE_ROLE_KEY` and RPC `run_scheduled_billing_notifications` (same logic as the edge function).

---

## 7. Billing reminders & email outbox (no Resend yet)

`run_scheduled_billing_notifications`:

- Creates in-app notifications / banners data paths firms already read.
- Inserts rows into `notification_deliveries` with `status = 'pending'` for email templates.

Until Resend is live, **this is expected**: ops can inspect pending outbox in SQL or a future admin UI. Do not block cron on email.

When domain is ready:

1. Set Edge secrets: `RESEND_API_KEY`, `EMAIL_FROM` (must match verified Resend domain, e.g. `CounselOne <noreply@contact.counselone.online>`), `APP_BASE_URL`.
2. Deploy Edge functions:
   - `send-billing-statement-email` — **billing compose with PDF attachment** (required for Billing → Compose email)
   - `send-invitation-email` — team / provision invites
   - `process-notification-deliveries` — flush `notification_deliveries` (invoice issued, reminders; includes PDF attachments from outbox payload)
   - `flush-firm-pending-emails` — immediate send after issue (JWT)
   - `process-billing-reminders` — daily queue + optional flush after run

```bash
npx supabase functions deploy send-billing-statement-email flush-firm-pending-emails process-notification-deliveries --use-api --yes
```
3. Schedule cron (Supabase or external): `process-billing-reminders` daily; `process-notification-deliveries` every 5–15 minutes.
4. Smoke test: `npm run ops:notification-deliveries` (service role) after queuing a pending row.

---

## 8. Production smoke checklist

- [ ] All migrations through `20261129100000` applied
- [ ] Vercel prod build with correct `VITE_*`
- [ ] Platform admin can sign in
- [x] Manual payment UAT passed ([SAAS_MANUAL_PAYMENT_UAT.md](SAAS_MANUAL_PAYMENT_UAT.md))
- [ ] `npm run ops:billing-reminders` succeeds once (check notifications / outbox)
- [ ] Edge function `process-billing-reminders` deployed + schedule configured
- [ ] Storage upload: firm proof + platform QR
- [ ] RLS: firm user cannot read another firm’s submissions (spot-check)

---

## 9. Rollback & incidents

- **Bad migration:** Restore Supabase backup or forward-fix with a new migration (never edit applied files in prod).
- **Cron double-run:** `run_scheduled_billing_notifications` should be idempotent per firm/day — if duplicates appear, capture `p_as_of` and submission ids and fix in a follow-up migration.
- **Service role leak:** Rotate key in Supabase Dashboard immediately; update Vercel/Edge secrets; redeploy functions.

---

## 10. Related docs

- [LAUNCH_PROGRESS.md](LAUNCH_PROGRESS.md) — readiness scoring
- [UAT_TEST_ACCOUNTS.md](UAT_TEST_ACCOUNTS.md) — pilot login
- [TESTING_CHECKLIST.md](TESTING_CHECKLIST.md) — calendar (optional)
- [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) — schema reference