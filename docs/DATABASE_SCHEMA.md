# Database schema

Migrations live in `supabase/migrations/` (apply in filename order).

## Phase 1 — Foundation

Source: `20251127000001_phase1_foundation.sql` (+ `002`, `003`, `004`)

### Core entities

- **profiles** — Application user profile linked to `auth.users`
- **platform_admins** — Platform operators (no automatic firm content access)
- **firms** — Tenant workspaces
- **firm_memberships** — User ↔ firm association with status
- **membership_roles** — Role assignments per membership
- **roles** / **permissions** / **role_permissions** — RBAC catalog (seeded)
- **firm_invitations** — Hashed token invitations
- **audit_events** — Append-only audit log

### Security functions

- `is_platform_admin()`, `has_active_firm_membership()`, `has_permission()`, `user_permission_codes()`
- `provision_firm()`, `create_firm_invitation()`, `accept_firm_invitation()`
- `log_audit_event()`

### RLS

RLS is enabled on all Phase 1 tables. Default deny enforced via membership and permission helpers. Audit rows have no update/delete policies for ordinary users.

---

## Phase 2 — Matters, contacts, intake (M01, M08)

Source: `20251128000001_phase2_matters_contacts_intake.sql`

### Enums

- `contact_kind` — person | organization
- `matter_status` — draft | active | on_hold | closed | archived
- `matter_party_role` — client, opposing_party, opposing_counsel, witness, related_party, other
- `lead_status` — new | qualified | conflict_review | cleared | declined | converted
- `conflict_decision` — pending | cleared | declined
- `note_visibility` — internal | team | restricted

### Tables

- **practice_areas** — Firm-scoped practice taxonomy
- **contacts** / **contact_aliases** — CRM directory and search aliases
- **matters** — Central matter record (reference number unique per firm)
- **matter_members** — Restricted-matter team access
- **matter_parties** — Contact roles on a matter
- **matter_notes** / **matter_status_history** — Notes and lifecycle audit
- **leads** / **lead_parties** — Intake inquiries and prospective parties
- **conflict_checks** / **conflict_matches** — Conflict workflow artifacts
- **lead_conversions** — One conversion per lead (unique on `lead_id`)

### Phase 2 RPCs

- `user_can_access_matter(p_firm_id, p_matter_id)` — Membership + permission + restriction rules
- `next_matter_reference(p_firm_id)` — `M-YYYY-####` style reference
- `run_lead_conflict_check(p_lead_id)` — Creates/updates check and matches
- `record_conflict_decision(p_lead_id, p_decision, p_rationale)` — Human reviewer decision
- `convert_lead_to_matter(p_lead_id)` — Transactional lead → contact + matter

### Phase 2 permissions (seeded)

`matter.read|create|edit|archive|manage`, `contact.read|create|edit|archive`, `intake.read|create|manage`, `conflict.review`, `lead.convert` — granted by role per migration.

### RLS (Phase 2)

All Phase 2 tables have RLS enabled. Matter SELECT/UPDATE uses `user_can_access_matter`. Firm isolation on `firm_id` for contacts, leads, and related rows. Conflict and conversion RPCs are `SECURITY DEFINER` with permission checks inside the function body.

### Matter case fields (in-phase UX)

Source: `20251204000001_matter_case_fields.sql` — `matter_category`, `client_role`, court/case columns.

### Revision 001 Phase A

Source: `20251208000001_revision_a_matter_fields.sql`

- **matters.case_title** — Official court case title (litigation); **matters.title** = firm matter name; **reference_number** = internal matter number; **docket_number** = court docket
- **matter_litigation_snapshots** — JSON archive when litigation details cleared (SELECT via `user_can_access_matter`)
- **archive_and_clear_matter_litigation(p_matter_id, p_reason)** — SECURITY DEFINER; requires `matter.edit`

`practice_area_id` on `matters` retained for history; matter UI no longer writes it.

### Revision 001 Phase B

Source: `20251209000001_revision_b_currency.sql`

- **normalize_currency_code(p_code)** — Validates ISO 4217-style 3-letter codes; raises `invalid_currency_code`
- **create_time_entry** / **create_expense** / **create_cashbook_entry** — Optional `p_currency`; defaults to firm or billing-rate currency when omitted
- **create_draft_invoice_from_unbilled** — Raises `mixed_currency_not_allowed` when unbilled time and expenses for the matter use more than one currency

Existing monetary tables already store `currency` (char(3)); Phase B wires RPC validation and UI filtering so totals are not mixed across currencies without conversion.

### Revision 001 Phase C

Source: `20251210000001_revision_c_calendar_integration.sql`

- **calendar_integrations** — Per user, per firm, per provider; connection metadata, calendar list JSON, sync/share settings (no tokens in client-readable rows)
- **calendar_integration_secrets** — OAuth tokens; RLS enabled with **no** authenticated policies (Edge Functions + service role only)
- **calendar_event_mappings** — Maps CounselOne `calendar_events` / `tasks` to external provider event IDs (duplicate prevention)
- RPCs: `list_my_calendar_integrations`, `update_calendar_integration_settings`, `disconnect_calendar_integration`

Edge: `calendar-oauth-start`, `calendar-oauth-callback`, `calendar-sync`. CounselOne → provider push only (authoritative source); generic external titles by default.

---

## Phase 3 — Documents (M02)

Source: `20251129000001_phase3_documents.sql`, `20251129000002_phase3_document_folder_scope.sql` (folder `folder_id` ↔ `matter_id` alignment on insert/update)

### Enums

- `document_upload_status` — pending | ready | failed
- `document_index_status` — pending | processing | ready | failed | skipped

### Tables

- **document_folders** — Firm- or matter-scoped folder tree (`parent_folder_id`)
- **documents** — Logical document with `current_version_id`, title FTS (`search_vector`), optional `archived_at`
- **document_versions** — Immutable file rows (`storage_path` unique, monotonic `version_number`)
- **document_index_jobs** — Placeholder queue for body/semantic indexing (Phase 3 baseline sets `skipped`)

### Storage

- Private bucket **`firm-documents`** — path pattern `{firm_id}/{document_id}/{version_id}/{file_name}`
- Storage RLS tied to `document_versions` and `user_can_access_document`

### Phase 3 RPCs

- `user_can_access_document(p_firm_id, p_document_id)` — Matter restriction + permissions
- `user_can_access_folder(p_firm_id, p_folder_id)` — Folder visibility
- `search_documents(p_firm_id, p_query, p_matter_id, p_limit)` — Title/description full-text only

### Phase 3 permissions (seeded)

`document.read|create|edit|download|archive`, `folder.manage` — granted by role per migration.

---

## Phase 4 — Tasks & calendar (M03)

Source: `20251130000001_phase4_tasks_calendar.sql`

### Enums

- `task_status`, `task_priority`
- `calendar_event_kind`

### Tables

- **tasks** — Matter-linked work items (assignee, due date, status)
- **calendar_events** — Deadlines, hearings, firm/matter dates

### RPCs

- `create_task`, `update_task_status`, `create_calendar_event`
- `user_can_access_task`, `user_can_access_calendar_event`, `firm_member_user_ids`

### Permissions

`task.read|create|edit|assign`, `calendar.read|create|edit`

---

## Phase 5 — Time & billing (M04 MVP)

Source: `20251131000001_phase5_time_billing.sql`, `20251131000002_phase5_payment_rls_hardening.sql`

### Enums

- `invoice_status` — draft | issued | partially_paid | paid | void

### Tables

- **billing_rates** — Firm/user/matter rate cards (optional; RPC fallback PHP 2,000/hr)
- **time_entries** — Billable time with snapshotted rate/amount; `invoice_line_id` when invoiced
- **invoices** — Matter-scoped AR; unique `(firm_id, invoice_number)` when issued
- **invoice_lines** — Line items; `time_entry_id` unique (one line per entry)
- **payments** / **payment_allocations** — Manual payments allocated to invoices

### RPCs

- `create_time_entry` — Permission + matter access; resolves rate; audit log
- `create_draft_invoice_from_time` — Locks eligible entries; rolls back empty draft
- `issue_invoice` — Assigns number; immutability baseline at issue
- `record_invoice_payment` — Caps at outstanding; updates status
- Helpers: `resolve_billing_rate`, `user_can_access_invoice`, `next_invoice_number`

### RLS

- **SELECT** on billing tables via membership, permissions, and matter/invoice access helpers
- **Mutations** intended via `SECURITY DEFINER` RPCs (no broad INSERT policies on invoices)
- **Audit fix (`000002`):** payment reads scoped via `user_can_access_invoice` on linked allocations

### Permissions (seeded)

`time.read|create|edit`, `billing.read|create|issue|record_payment|void` — role grants per migration.

---

## Phase 6 — Expenses & cashbook (M05/M06 MVP)

Source: `20251201000001_phase6_expenses_cashbook.sql`

### Enums

- `expense_status` — draft | submitted | approved | rejected
- `cashbook_entry_kind` — receipt | disbursement | adjustment

### Tables

- **expense_categories** / **expenses** — Matter costs with approval workflow
- **cashbook_categories** / **cashbook_entries** — Operating cash; idempotent `source_type` + `source_id`
- **invoice_lines.expense_id** — Links approved expenses to invoices

### RPCs

- `create_expense`, `submit_expense`, `review_expense`, `mark_expense_paid`
- `create_draft_invoice_from_unbilled` — Time + approved billable expenses
- `create_cashbook_entry` — Manual lines
- `record_invoice_payment` (replaced) — Also posts cashbook receipt

### Permissions

`expense.*`, `cashbook.read|create`, `report.read`

---

## Phase 7 — Trust & retainers (M07 MVP)

Source: `20251202000001_phase7_trust_retainers.sql`

**Patch:** `20251202000002_phase7_post_client_fund_entry_fix.sql` — fixes permission branch in `post_client_fund_entry` (required if 01 was applied before 2026-11-27 audit fix).

### Enums

- `fund_ledger_entry_type`, `retainer_status`

### Tables

- **trust_accounts**, **client_fund_accounts**, **fund_ledger_entries**
- **retainer_agreements**, **retainer_usage**

### RPCs

- `create_client_fund_account`, `post_client_fund_entry`, `apply_client_fund_to_invoice`
- `create_retainer_agreement`, `allocate_time_to_retainer`

### Permissions

`trust.*`, `retainer.read|create|manage`

---

## Phase 8 — Practice groups & governance

Source: `20251203000001_phase8_practice_governance.sql`

### Tables

- **offices**, **practice_groups**, **practice_group_members**
- **matters**: `office_id`, `practice_group_id` (nullable)

### RPCs

- `upsert_office`, `upsert_practice_group`, `set_practice_group_member`, `assign_matter_practice_group`
- `set_membership_roles`, `set_matter_team_member`, `set_matter_restricted`

### Permissions

`practice.read|manage`, `governance.read`

---

## Platform Ops — subscription profiles

Source: `20251206000001_platform_subscription_profiles.sql`

### Enums

- `firm_account_type` — partner | standard | trial | suspended_billing
- `firm_billing_status` — none | payment_pending | active | past_due

### Tables

- **firm_subscription_profiles** — 1:1 with `firms` (seats, monthly PHP display amount, billing metadata, operator notes)

### RLS

- Firm members with `settings.read` may **SELECT** own firm profile.
- **No** tenant INSERT/UPDATE (operators use RPC only).

### RPCs

- `get_firm_subscription(p_firm_id)` — firm-facing read (members + `settings.read`)
- `platform_list_firms(p_search, p_limit, p_offset)` — operator directory
- `platform_get_firm(p_firm_id)` — operator firm summary
- `platform_upsert_firm_subscription(...)` — operator edit + audit `platform.subscription_updated`

Auto-created on firm insert via trigger `firms_after_insert_subscription_profile` (backfill included for existing firms).

---

## TypeScript types

Manual types in `src/types/database.ts` (includes Phase 1–8 and Platform Ops). Run `supabase gen types` after migrations are applied to replace or reconcile with generated types.