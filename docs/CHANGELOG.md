# Changelog

## 2026-11-27 — Revision 001 Phase C (Calendar integration)

- Migration `20251210000001_revision_c_calendar_integration.sql` — `calendar_integrations`, `calendar_integration_secrets`, `calendar_event_mappings`, settings/disconnect RPCs
- Edge functions `calendar-oauth-start`, `calendar-oauth-callback`, `calendar-sync` (Google + Microsoft outbound sync; tokens server-side only)
- Firm **Settings → Calendar integrations** UI; link from Legal Calendar header
- Live OAuth/sync **unverified** until provider credentials and Edge secrets are deployed (UI does not fake a connection)

## 2026-11-27 — Revision 001 Phase B (Multi-currency)

- Migration `20251209000001_revision_b_currency.sql` — `normalize_currency_code`, optional `p_currency` on create time/expense/cashbook RPCs, mixed-currency guard on `create_draft_invoice_from_unbilled`
- `CurrencySelect`, `CurrencyFilter`, `currencies.ts`, `currency-aggregate.ts`; `money.ts` formats by ISO code (no USD→PHP hack)
- Firm settings default currency; currency on time, expenses, cashbook create flows
- Dashboards/reports aggregate per selected currency (billing, reports, overview, trust, retainers)
- Platform provision form uses `CurrencySelect`
- `npm run build` / `npm run lint` **PASS** (2026-11-27)

## 2026-11-27 — Revision 001 Phase A (Matter management)

- Migration `20251208000001_revision_a_matter_fields.sql` — `matters.case_title`, `matter_litigation_snapshots`, RPC `archive_and_clear_matter_litigation`
- Matter UI terminology (New Matter, Matter name, Matter number, Matter team)
- Litigation-only **Case details** (merged court + legal fields); practice area removed from matter create/edit
- Overview tab parity, confirm dialog when downgrading litigation → non-litigation
- `npm run build` **PASS** (2026-11-27)

## 2026-11-28 — Phase 2 audit fixes

- Matter parties read-only view; workspace access messaging; invalid tab redirect
- Migration `20251128000002` — `matter_status_history` INSERT RLS policy
- Matter create audit/`created_by`; activity tab permission gate; contacts pagination
- Overview metric error handling; pending module copy; intake matches null-safety

## 2026-11-28 — Phase 2 legal workspace (M01 + M08)

- Added migration `20251128000001_phase2_matters_contacts_intake.sql` (matters, contacts, leads, conflicts, RLS, RPCs)
- Matter register, eight-tab workspace (overview, parties, notes, activity live; other tabs pending)
- Contacts directory and intake/conflict/conversion UI
- Overview dashboard counts and links; navigation `CURRENT_PHASE = 2`
- Extended `src/types/database.ts` for Phase 2 tables and RPCs
- Build/lint verified; TanStack Table via legacy adapter on list pages

## 2026-11-27 — Phase 1 audit fixes

- Fixed profile menu navigation to `/app/:firmId/settings/profile`
- Redirect unauthorized firm workspace URLs to `/app`
- Added save confirmation on firm and profile settings; invalidate firm queries after save
- Hardened audit RLS (remove client INSERT); fixed invitation upsert SQL (`002`, `003` migrations)
- Updated implementation status and testing checklist with audit results

## 2026-11-27 — Phase 1 foundation (initial scaffold)

- Initialized React + Vite + TypeScript strict + Tailwind v4 project
- Added enterprise application shell with CounselOne branding
- Added Supabase client integration and Phase 1 SQL migration
- Implemented auth pages, protected routing, firm workspace shell
- Implemented overview, team invitations, settings, audit list, platform provisioning
- Documented setup, schema, design tokens, and implementation status