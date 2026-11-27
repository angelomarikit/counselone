# Changelog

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