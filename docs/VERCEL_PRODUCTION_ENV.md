# Vercel production environment

**Canonical app URL:** https://www.counselone.online

Set **Production** environment variables in Vercel → Project → Settings → Environment Variables (redeploy after changes).

| Variable | Value (production) |
|----------|-------------------|
| `VITE_SUPABASE_URL` | `https://tmjoabfuwuwtehleayfw.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Publishable/anon key (not service role) |
| `VITE_SITE_URL` | `https://www.counselone.online` |

**Never** set `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, or `CRON_SECRET` on Vercel for the SPA — those belong in `.env.local` (local ops) and **Supabase Edge secrets** only.

After updating variables: **Redeploy** production so the build embeds `VITE_SITE_URL` for Open Graph and absolute links.

**Billing email PDFs:** `api/render-client-document-pdf` uses the same `VITE_SUPABASE_*` vars to verify the signed-in user, then prints the Billing PDF HTML with headless Chrome. Optional override: `CHROMIUM_PACK_URL` (defaults to the Sparticuz Chromium 158 pack on GitHub).

Supabase Edge secrets (Dashboard or `npm run ops:push-email-secrets`):

| Secret | Production value |
|--------|------------------|
| `APP_BASE_URL` | `https://www.counselone.online` (no trailing slash) |
| `EMAIL_FROM` | `CounselOne <noreply@contact.counselone.online>` |
| `RESEND_API_KEY` | Resend API key (send-only) |

Cron (already on linked Supabase when scripts succeed):

- `counselone-billing-reminders-daily` — 02:00 UTC
- `counselone-notification-deliveries` — every 5 minutes