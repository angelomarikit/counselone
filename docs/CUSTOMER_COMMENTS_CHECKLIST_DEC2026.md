# Customer comments checklist (3 December 2026)

**Source:** `CounselOne-Comments-3-December-2026.pptx`  
**Implementation pass:** 2026-12-03 — migration `20261203120000_customer_comments_dec2026.sql` + frontend  
**Apply DB:** `npx supabase db push --linked` then **redeploy Vercel**

| Slide | Ask | Status |
|-------|-----|--------|
| 1 | Solo/small firms + tagline | **Done** — hero, login sidebar, `MARKETING_TAGLINE` |
| 2 | Package pricing | **Done** — two plans: Practice (first) / Enterprise; Starter retired (4 Dec) |
| 4 | Pilot ₱999 / ₱1,490 until Jan | **Done** — marketing + checkout use `calculateMarketingPrice` |
| 6 | Multi-recipient invoice email | **Done** — `list_invoice_email_recipients` + issue/resend checkboxes |
| 7 | Edit/delete clients | **Done** — edit + archive (“Remove”) |
| 8 | Manual billing | **Done** — manual draft + prominent billing card |
| 9 | Retainer + rollover months + monthly tracking | **Done** — rollover months on create; monthly panel + `get_retainer_period_summary`; daily `advance_retainer_periods` in billing cron |
| 10 | Timer, VAT, currency on billing | **Done** — timer; VAT toggles; currency on manual/issue |
| 13 | “Everything… in one place.” | **Done** — hero + login |
| 14 | Calendar included; add-on prices | **Done (calendar)** — Google/Outlook integration listed in Practice features; Calendar add-on removed. Other add-on $ still catalog defaults |
| 17 | “Seamlessly integrated…” | **Done** — hero subcopy + login |
| 18 | One Partner tagline | **Done** — wordmark |
| 19 | Matter save permission | **Fixed** — RLS on `INSERT … RETURNING` (not role permissions); migration `20261205000000` + app insert flow |
| 20–21 | Manual billing + time blocked | **Ready** — migration on linked DB; **redeploy Vercel** for prod UI |
| 22 | USD/PHP per client; demo data | **Done (billing)** — contact + matter `billing_currency`; marketing GIF still labeled demo |

## Deploy checklist

1. `npx supabase db push --linked`
2. Vercel production deploy (current `main`)
3. UAT: create matter → manual invoice → issue with recipient checkboxes → retainer with rollover months