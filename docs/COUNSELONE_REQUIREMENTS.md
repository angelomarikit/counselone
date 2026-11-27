# CounselOne — Master Functional & Technical Requirements

**Version:** 1.0 · Draft for implementation review · November 2026  
**Product:** Legal Practice Management System  
**Intended audience:** Product owner, developers, Cursor coding agent, QA testers

## 1. Purpose and scope

CounselOne provides one workspace for legal matters, documents, tasks, time, billing, expenses, cashbook, client funds, intake and governance. Its enterprise capabilities support multiple teams, configurable practice groups, permissions, audit history, reporting, integrations, migration and adoption.

**Requirements convention:** The nine modules and nine enterprise capabilities are confirmed from the supplied screenshots. All detailed workflows, field names, state transitions, role definitions, database design, routes, architecture and acceptance tests below are proposed implementation specifications, not additional client-approved commitments. MUST indicates the proposed build baseline; REVIEW indicates an unresolved decision. Do not treat a suggested implementation as a legal or accounting rule.

## 2. Cursor working instructions

- Read this entire file before coding. Inspect the existing repository, package versions, migrations, schema and working features. Do not replace working code unnecessarily.
- Implement one phase at a time. First produce a plan naming affected files, schema changes, permissions, risks and tests. Keep a progress file `docs/IMPLEMENTATION_STATUS.md` with requirement IDs, migration names, routes, test results and remaining blockers.
- Use real persisted data, not simulated functionality. Demo records must be explicitly marked and seeded only in development/test environments.
- Every applicable screen needs loading, empty, error, unauthorized and success states; responsive layouts; field validation; accessible keyboard navigation; and clear confirmation for destructive operations.
- Never expose privileged keys in frontend code. Enforce authorization in the database and server, not merely by hiding buttons. Never disable RLS to fix permission issues.
- Provide ordered, versioned SQL migrations, rollback or recovery notes, `.env.example` with placeholders, and setup instructions. Do not apply destructive migrations or production data changes without approval.
- Run type checks, lint, tests and production build before marking a phase complete. If credentials or provider access are missing, label the feature blocked, not complete.

## 3. Visual identity and application shell

| Token | Value | Proposed use |
|---|---|---|
| Midnight Navy | `#172B3A` | Sidebar, primary actions, titles |
| Muted Gold | `#B89A62` | Accent, selected navigation, decorative highlights |
| Warm Ivory | `#F4F2ED` | Main workspace background |
| Slate Teal | `#344B50` | Secondary actions, supporting panels, charts |

Use white/neutral surfaces for readable cards and tables; semantic warning/error/success colors only where necessary. Avoid gold small text on ivory due to insufficient contrast; test accessible contrast. Proposed fonts: Inter for UI, Playfair Display sparingly for branding. Use consistent Lucide icons, focus rings, restrained borders, and full-width desktop layouts with no unnecessary outer gutters. On mobile use a collapsible sidebar, stacked summaries and scrollable tables or card alternatives.

Proposed global shell: firm switcher (only authorized firms), sidebar, breadcrumbs, global search (permission filtered), notifications, profile menu, quick-create action. Dashboard shows scoped active matters, deadlines, assigned tasks, unbilled time, outstanding invoices and authorized financial summaries. Dashboard totals must link to matching filtered records.

## 4. Architecture and access model (proposed)

React + TypeScript, Tailwind CSS v4, Supabase PostgreSQL/Auth/Storage, Vercel; server-side or edge functions for privileged transactions, email and integrations; Recharts for analytics. Use a multi-tenant architecture with firm-scoped rows and storage paths. A user may belong to multiple firms but must select an authorized workspace. Tenant isolation is mandatory even before commercialization. No public self-registration or subscription billing is assumed; initial onboarding may be invitation-based.

| Role | Default access (subject to firm configuration) |
|---|---|
| Platform administrator | Provision firms and manage platform operations; no routine access to confidential matter content |
| Managing partner | Firm-wide authorized operational and financial reporting; restricted matters require explicit access |
| Firm administrator | Memberships, settings, practice groups and permissions; content access separate from administrative privileges |
| Lawyer | Assigned/authorized matters, time, tasks, documents, approved billing actions |
| Paralegal | Authorized matters, documents, tasks and permitted time entries |
| Legal secretary | Authorized contacts, calendars and administrative work |
| Accounting officer | Authorized invoices, payments, expenses, cashbook and client-fund records |
| Client | Optional future portal; no access by default, not a confirmed requirement |

Model permissions as action + resource + scope, e.g. `matter.read`, `matter.edit`, `document.download`, `invoice.issue`, `trust.disburse`, `audit.read`. Evaluate active firm membership, role grants, practice-group scope, matter membership and explicit restrictions. Default deny; a matter restriction overrides ordinary grants. Financial approval rights are separate from creation rights. Platform support access, if ever needed, must be explicitly authorized, time limited and audited. Test two firms, restricted matters and different roles in every relevant module.

## 5. Module M01 — Matter operations

**Confirmed scope:** Matter workspaces with eight tabs; party/contact linking; court and docket details; status and practice-area tagging. Matters are the central record connecting all work.

**Proposed behavior:** A permitted user creates a matter after intake/conflict clearance or an authorized manual opening. Assign a firm-unique reference, title, client, practice area/group, responsible lawyer, team, status, opening date, description and optional court, branch, docket number and jurisdiction. Support search, filters, sorting, archive and permission-controlled editing. Proposed lifecycle: Draft → Active → On Hold → Closed → Archived; reopening requires authorization and reason. Do not delete matters with linked records.

Eight proposed tabs:

| Tab | Functions |
|---|---|
| Overview | Summary, client, assigned team, court/docket, status, practice area, recent activity |
| Parties | Link existing contacts; client, opposing party, counsel, witness or configurable role |
| Documents | Matter folders, uploads, search, versions |
| Tasks | Assigned tasks, status, priority, dependencies |
| Deadlines | Hearings, filings and other due dates; reminders |
| Notes | Dated notes and communication records, author and visibility |
| Financials | Time, expenses, invoices, payments and authorized fund summaries |
| Activity | Permission-filtered audit history |

**Data:** `matters`, `matter_members`, `matter_parties`, `contacts`, `matter_notes`, `matter_status_history`, `practice_areas`, `calendar_events`.

**Acceptance:** Create a matter and link several contacts without duplication; retrieve by docket or client; update status and see audit entry; show all eight tabs with consistent matter context; unauthorized user cannot access the matter by URL or direct API; closure preserves documents and financial history.

## 6. Module M02 — Document and knowledge management

**Confirmed scope:** Folder hierarchy with move/rename, full-text and semantic search, version control/audit history, secure encrypted cloud storage.

**Proposed behavior:** Create nested firm or matter folders; upload documents with title, file type, tags, author, matter, and confidentiality scope. Validate file size/type; use quarantine/scanning where available before making files accessible. Store files privately and issue short-lived authorized download links. Rename or move documents without losing identity or version history; prohibit cyclic folder moves and cross-tenant moves. New versions are separate immutable files, with uploader, time and version notes. Restore an old version by creating a new version. Deletion is soft/archive first, subject to retention and legal hold decisions.

Search pipeline: authorized extraction jobs index supported document formats; use PostgreSQL full-text search plus optional vector embeddings for semantic similarity. Show title, authorized snippet, matter and version. Apply access filters before returning results, including snippets and embeddings. Scanned files need a separate OCR capability if required. Never send confidential documents to an external extraction/embedding provider without approved data-processing arrangements. Encrypt in transit and at rest using verified provider configuration; do not claim end-to-end encryption unless implemented and tested.

**Data:** `document_folders`, `documents`, `document_versions`, `document_tags`, `document_index_jobs`, `document_chunks` (optional embeddings). Private storage path uses firm ID and immutable document/version ID.

**Acceptance:** Upload, rename, move and retrieve a file; two versions remain retrievable; search returns a known text match and an approved semantic query; index failure is visible and retryable; another firm cannot access files or search snippets; expired links fail.

## 7. Module M03 — Workflow coordination

**Confirmed scope:** Task assignment/status, deadline-linked tasks, priority and overdue indicators, team workload visibility.

**Proposed behavior:** Create tasks from a matter, calendar event or reusable workflow template. Capture title, description, assignee, creator, priority, due date/time, status and optional dependency. States: To Do, In Progress, Blocked, Done, Cancelled. Priority: Low, Normal, High, Urgent. Overdue is derived from deadline and incomplete status, not stored as a conflicting status. Show My Tasks, team board, list and calendar views. Only authorized users can assign across teams. A deadline change should prompt or apply an explicitly configured rule for linked tasks; preserve audit history. Templates may generate tasks with relative dates and assigned roles; approval gates can require a designated approver.

**Data:** `tasks`, `task_dependencies`, `task_comments`, `workflow_templates`, `workflow_template_steps`, `workflow_instances`, `calendar_events`, `notifications`.

**Acceptance:** Assign a task, receive a notification, update status, show overdue correctly in firm timezone, avoid dependency cycles, instantiate a workflow only once per request, and calculate workload from authorized incomplete tasks.

## 8. Module M04 — Time, billing and collections

**Confirmed scope:** Billable time, customizable rates, multi-currency invoices from time/expenses, branded invoices and email delivery, payments and outstanding balances.

**Proposed workflow:** Record manual time or timer sessions against matter/user/date/activity with duration, billable flag, currency and rate. Snapshot the approved rate on the entry/invoice line so future rate changes do not change history. Nonbillable time remains reportable but cannot be invoiced. Select approved unbilled time and eligible expenses to create draft invoice. Allow descriptions, approved adjustments, tax details, issue date, due date and firm branding. Issue with unique firm invoice number and immutable financial snapshot; generate PDF and email through configured provider. Record delivery status and retries separately from invoice state.

Invoice lifecycle: Draft → Issued → Partially Paid → Paid; Void or credit-note adjustment only by authorized user. Overdue is a derived indicator. Record partial/full payments with method, date, reference and allocation; payments cannot silently exceed outstanding amount. Excess payment handling requires explicit policy. Void/reverse posted payments with reason rather than delete. Use decimal/numeric monetary values, currency codes and explicit rounding. Do not sum different currencies without documented conversion; MVP can report per currency. Online payment gateway is not confirmed; manual payment recording is the baseline proposal.

**Data:** `time_entries`, `billing_rates`, `invoices`, `invoice_lines`, `payments`, `payment_allocations`, `credit_notes`, `invoice_delivery_events`.

**Acceptance:** Example: 2 hours × PHP 2,000 + PHP 500 expense = PHP 4,500 before tax/adjustments; PHP 1,500 payment leaves PHP 3,000. No duplicate invoicing of the same entry, even on concurrent requests. Invoice PDF matches issued values; failed email does not mark invoice paid; report separates currencies.

## 9. Module M05 — Matter expenses and receipts

**Confirmed scope:** Billable/internal expenses; receipts, vendor, VAT and withholding details; draft invoice inclusion; unrecovered and reimbursed costs.

**Proposed behavior:** Capture matter, expense date, category, vendor, description, amount/currency, billable flag, optional receipt, tax components, payment source and approval status. Workflow: Draft → Submitted → Approved/Rejected; approved billable expenses may be allocated to a draft invoice. Track incurred, paid, billed and recovered amounts as distinct concepts. Internal expenses never enter client invoices automatically. Expense payment and client reimbursement are separate events. Receipt upload follows M02 controls. Posted expense corrections require authorized adjustment. Tax rates and withholding rules are configurable only after accountant review; do not hardcode assumptions.

**Data:** `expenses`, `expense_categories`, `expense_receipts`, `expense_approvals`, `expense_payments`, invoice line references.

**Acceptance:** Record paid billable filing fee and internal expense; attach receipt; approve and add eligible expense once to an invoice; show unrecovered cost until payment is allocated; retain tax details and correction history.

## 10. Module M06 — Cashbook and matter profitability

**Confirmed scope:** Monthly income vs expenses; fees collected and net contribution by matter; outstanding invoices/unbilled work; CSV/PDF reports with currency filters.

**Proposed behavior:** Cashbook records actual operating cash receipts and disbursements from posted payments and paid expenses, plus authorized manual entries with reference and category. Avoid counting invoice issuance as cash receipt. Exclude client trust deposits from operating income; record approved transfers separately with linked references. Provide date, matter, team, category and currency filters. Monthly net cash = operating receipts minus operating disbursements. Proposed matter cash contribution = collected fees allocated to matter minus attributable paid costs; label as contribution, not full accounting profit, unless overhead policy is approved. Show unbilled work and receivables separately. Export exactly the filtered results with report date, currency and totals; authorize export independently.

**Data:** `cashbook_entries`, `cash_accounts`, `cashbook_categories`, financial views derived from invoices, allocations, time and expense payments.

**Acceptance:** A payment posts once to cashbook; a trust deposit does not inflate firm revenue; reversal adjusts totals with traceability; CSV/PDF agree with on-screen filters; currency totals are not mixed; restricted matters do not leak via aggregates.

## 11. Module M07 — Client funds, trust and retainers

**Confirmed scope:** Deposits, refunds, invoice applications; client statements/low-balance alerts; trust deposits, disbursements and balances; retainer hours, rollover and utilization.

**Proposed behavior:** Maintain separate operating, client-fund/trust and retainer records. A client-fund account is scoped to client/matter, currency and configured trust account. Record deposits, approved disbursements, refunds and invoice applications with amount, date, reference, actor and reason. Use append-only posted ledger entries, transactional posting and reversal records. Reject negative available balances and duplicate postings; do not allow transfers between clients by default. Applying funds to invoices requires approved authorization and linked ledger/payment entries; reconcile trust and operating records without double counting. Generate client statements with opening balance, movements and closing balance; configurable low-balance alert. Reconciliation against bank statements and approval separation are proposed controls, not a guarantee of regulatory compliance.

Retainer agreements define period, fee, included hours, start/end, eligible services, rollover policy, overage rate and approval. Track utilization from approved eligible time; show remaining hours and period history. Retainer fee treatment, unused hours, advance fees and transfer timing require legal/accounting approval. Do not assume a retainer is automatically earned revenue or equivalent to trust funds.

**Data:** `trust_accounts`, `client_fund_accounts`, `fund_transactions`, `fund_ledger_entries`, `fund_approvals`, `reconciliations`, `retainer_agreements`, `retainer_periods`, `retainer_usage`.

**Acceptance:** Deposit PHP 20,000, apply approved PHP 5,000, refund PHP 2,000; balance PHP 13,000. Concurrent disbursements cannot overspend; duplicate request cannot post twice; statements reconcile; rollover follows configured agreement; no unauthorized access or cross-client fund use.

**REVIEW / release gate:** Client must approve applicable trust accounting, tax, retainer and financial posting policies before live use. Implement tested accounting controls; this specification is not regulatory certification.

## 12. Module M08 — Client intake and relationship management

**Confirmed scope:** Lead capture/qualification, conflict check workflow, contacts with roles, lead-to-matter conversion.

**Proposed behavior:** Authorized staff capture inquiry source, contact, requested service, prospective parties, notes, assigned owner and status. Suggested states: New → Qualified → Conflict Review → Cleared/Declined → Converted. Search existing contacts, aliases and matter parties for exact and approximate potential conflicts; limit displayed restricted information to authorized reviewers. A human reviewer records decision, rationale, date and approval; automated matching never guarantees absence of conflict. Block conversion while review is unresolved, with only explicitly approved override process if adopted. Convert a cleared lead transactionally to client/contact and matter, preserve source history, avoid duplicates. Contacts support person/organization, communication details, aliases and multiple matter roles. Restrict sensitive inquiry data and apply approved retention.

**Data:** `leads`, `lead_parties`, `contacts`, `contact_aliases`, `conflict_checks`, `conflict_matches`, `lead_conversions`.

**Acceptance:** Existing opposing party produces possible match; reviewer records decision; unresolved lead cannot convert; repeated conversion creates only one matter; contact may serve different roles in different matters; restricted results do not disclose confidential data.

## 13. Module M09 — Firm governance

**Confirmed scope:** Role-based access, matter-level permissions, complete audit trail and user activity history.

**Proposed behavior:** Invite/deactivate users; assign roles, practice group and permitted matters; configure permissions; revoke access promptly when memberships change. Use server-enforced RLS and storage authorization. Log security-sensitive reads/downloads and all supported mutations, approvals, exports, permission changes and sign-in activity where available. Store actor, firm, action, entity, timestamp, request/correlation ID and minimal safe change details; never log passwords, tokens or full confidential documents. Audit rows are append-only for normal users, searchable and permission restricted; retention/tamper-resistance policies must be approved. Show user activity timeline and matter activity. Capture denied access events through appropriate server logging where feasible. Do not claim every action is logged until audit coverage is verified.

**Data:** `firms`, `profiles`, `firm_memberships`, `roles`, `permissions`, `role_permissions`, `membership_roles`, `matter_access_rules`, `audit_events`, `security_events`.

**Acceptance:** Role change updates effective access; deactivated user cannot query protected data; audit shows actor and action; ordinary users cannot change/delete audit events; exports and financial approvals are recorded; direct API requests respect the same restrictions as UI.

## 14. Enterprise capabilities

| ID | Confirmed capability | Proposed implementation and acceptance |
|---|---|---|
| E01 | Multi-team operations | Offices, teams and practice groups per firm; assign memberships and matters. Test office-scoped and cross-team authorized access. |
| E02 | Practice-group configuration | Configure matter types, required fields, task templates and approval flows. Version templates; existing matters retain their original configuration unless migrated explicitly. Test two distinct practice groups. |
| E03 | Role and matter permissions | Implement section 4 and M09. Test resource/action/scope permissions and restricted matters across UI, API, storage and reports. |
| E04 | Audit history | Implement M09 event logging and traceability. Test creation, edit, export, approval and access changes. |
| E05 | Workflow standardization | Implement M03 versioned templates, relative deadlines and approvals. Test repeatable instantiation without duplicates. |
| E06 | Reporting and visibility | Authorized dashboards for workload, deadlines, matter progress and billing activity. Test drill-down and matching filtered totals. |
| E07 | Integration options | Google Calendar and Outlook are named in the source. Proposed initial integration: authorized calendar connection, explicit event export/sync direction, token protection, retries and duplicate prevention. Confirm providers, OAuth scopes, recurrence and sync conflict policy before coding; other business systems are unspecified. |
| E08 | Migration support | CSV templates, field mapping, dry-run validation, duplicate detection, import summary and row-level errors. Shared-drive or legacy-system files require approved mapping and access checks. Test import with valid and invalid rows; no silent partial corruption. |
| E09 | Training and adoption | Provide administrator guide, staff onboarding, test workspace, walkthroughs and post-launch issue intake. This includes service deliverables, not necessarily a standalone application module. |

## 15. Proposed routes and screens

| Route | Screen |
|---|---|
| `/login` | Authentication and password recovery |
| `/app/:firmId/overview` | Firm overview |
| `/app/:firmId/matters` | Matter register |
| `/app/:firmId/matters/:matterId/:tab` | Eight-tab matter workspace |
| `/app/:firmId/documents` | Document library and search |
| `/app/:firmId/tasks` | Task board/list and workload |
| `/app/:firmId/calendar` | Deadlines and events |
| `/app/:firmId/contacts` | Client/contact directory |
| `/app/:firmId/intake` | Leads and conflict review |
| `/app/:firmId/time` | Time entries and rates |
| `/app/:firmId/billing` | Invoice register, editor, detail and payments |
| `/app/:firmId/expenses` | Expense register and approval |
| `/app/:firmId/cashbook` | Operating cash entries |
| `/app/:firmId/funds` | Client funds and trust ledger |
| `/app/:firmId/retainers` | Retainer agreements and utilization |
| `/app/:firmId/reports` | Operational and financial reports |
| `/app/:firmId/team` | Offices, practice groups and members |
| `/app/:firmId/governance` | Roles, permissions and access rules |
| `/app/:firmId/audit` | Activity history |
| `/app/:firmId/settings` | Firm profile, branding, integrations, templates |
| `/platform` | Restricted platform administration |

## 16. Database and integration implementation rules

- Core relationship: firm → offices/practice groups → members and matters; matter → parties, notes, documents, tasks, deadlines, time, expenses and invoices. Invoice → lines and payment allocations. Client fund account → ledger transactions. Retainer → periods and usage. Audit events reference all supported resources.
- Proposed shared fields: UUID ID, firm ID, created/updated timestamps, creator/updater where appropriate, status, archive timestamp. Enforce firm consistency with tenant-aware foreign keys or equivalent validated transactional logic. Index firm IDs, commonly filtered statuses, due dates, matter references and search fields.
- Use UTC timestamps with firm-specific display timezone; date-only legal deadlines should preserve intended local date. Default currency/timezone are configurable, not hardcoded. Monetary values use exact decimal arithmetic; no floating-point balance calculations.
- Authoritative financial operations run in transactional server/database functions: invoice issuance, payment allocation, trust posting/reversal and lead conversion. Use uniqueness constraints and idempotency keys; lock relevant balances when posting. UI cannot directly write derived totals.
- Store attachments privately; enforce tenant and matter scope at upload/download; short-lived signed URLs are bearer credentials and must not appear in logs. Define orphan cleanup, backup/restore testing, retention, legal holds and deletion policies before production.
- External provider calls use server-only secrets, authorized credentials, least privilege and retry controls. Verify webhook signatures where supported. Queue email, document indexing and calendar sync; persist job status and error summaries. Do not block core record creation on an optional integration failure.
- Use migration scripts and generated database types; test schema against a clean database and an upgrade from the previous version. Separate dev, staging and production. No real client files in test fixtures.

## 17. Suggested development phases and release gates

| Phase | Scope | Completion gate |
|---|---|---|
| 1 — Foundation | Design tokens, app shell, auth, firm memberships, teams, permissions, RLS, audit foundation | Two-tenant isolation tests, login and navigation, responsive UI, migrations and build pass |
| 2 — Legal workspace | M01 matters, M08 contacts/intake/conflicts, M03 tasks/deadlines | Cleared lead converts to matter, all eight tabs have working core views or explicitly marked pending dependencies, workflow tests pass |
| 3 — Documents | M02 folder management, versioning, storage and search | Private access and version/search tests pass; embedding provider approved or semantic search explicitly pending |
| 4 — Billing and expenses | M04/M05 time, rates, invoice drafts/issue/PDF/email, payments, expense approval | Invoice calculations, duplicate prevention, payment allocation and authorization tests pass |
| 5 — Financial controls | M06/M07 cashbook, profitability, trust, client funds, retainers and reports | Accounting policies approved, ledger reconciliation and concurrent posting tests pass |
| 6 — Enterprise and launch | E01–E09 completion, advanced permissions, reporting, approved integrations, migration, training | End-to-end UAT, security review, backup restore, production readiness and client acceptance |

Do not represent the entire product as delivered until all confirmed requirements are implemented or explicitly deferred by the client. Phase numbers are recommendations, not contractual delivery dates.

## 18. End-to-end QA scenarios

1. Create Firm A and Firm B. Invite staff with different roles. Verify no cross-firm visibility via direct URLs, search, reports, exports or storage.
2. Create inquiry and run conflict checks. Approve manually; convert into a matter. Add parties, docket and assigned team; confirm audit history.
3. Create a deadline, generate tasks from a template, assign staff, and verify overdue and workload views.
4. Upload a confidential document, create version two, search and restore; confirm restricted member cannot access either version or snippet.
5. Record billable/nonbillable time and expense receipts; approve eligible items, issue invoice, generate PDF, record partial payment, check outstanding and cashbook.
6. Record a client deposit, approved invoice application and refund; reconcile fund balances; simulate duplicate and concurrent disbursements. Verify trust money is not counted as ordinary revenue.
7. Set retainer allowance and rollover configuration; approve eligible time and verify hours and period utilization.
8. Deactivate a member; verify authorization is revoked; inspect audit events. Export scoped reports and compare against records.
9. Run a migration dry-run, fix invalid rows and import valid records; verify no duplicate contacts or matters. Test provider failures and retries in staging.
10. Test desktop/tablet/mobile UI, keyboard navigation, form validation, error states, timezone boundaries, currency precision, archive behavior, backup restore and production build.

## 19. Decisions requiring product owner/client approval

- Confirm exact eight matter tabs, permitted communication features and required matter fields.
- Confirm roles, restricted matter behavior, office/team access, approval hierarchy and whether a client portal is required.
- Confirm accounting jurisdiction, invoicing and tax rules, invoice numbering, rounding, exchange rates, trust banking/reconciliation and retainer policies.
- Confirm document storage limits, extraction formats, embedding provider, confidentiality requirements, retention, legal holds and backup objectives.
- Confirm Google/Outlook sync direction, email provider, reminder channels, integrations, migration formats and historical data volume.
- Confirm SaaS tenant onboarding, platform support access and commercialization/subscription scope. Multi-tenant readiness does not imply subscription billing is included.
- Confirm performance targets, supported browsers, final design details and UAT sign-off owners.

## 20. Revision 001 — Phases A & B (implemented in repo, 2026-11-27)

**Phase A:** Matter terminology (Matter name, Matter number, Matter team); litigation **Case details** with separate `case_title` and `docket_number`; practice area removed from matter create/edit; litigation snapshot RPC when downgrading matter type.

**Phase B:** Multi-currency — normalized ISO codes, optional currency on financial create RPCs, mixed-currency guard on draft invoices, firm default currency and per-screen currency filters (no cross-currency KPI totals).

**Phase C:** Calendar integration — Google/Microsoft OAuth via Edge Functions, Settings UI, outbound sync with mapping table and privacy defaults. Live provider testing blocked until OAuth apps are configured.

Phase D not started.

## 21. Starter prompt for Cursor

Read `docs/COUNSELONE_REQUIREMENTS.md` in full. This document is the source of truth for the proposed CounselOne implementation. First inspect the existing repository and list the current stack, routes, components, migrations and gaps against requirements M01–M09 and E01–E09. Create `docs/IMPLEMENTATION_STATUS.md` with a traceability matrix. Plan Phase 1 only, then implement it in small tested steps. Use the exact four brand colors and full-width responsive enterprise layout. Enforce firm isolation, role and matter permissions and audit logging from the foundation. Do not implement unapproved financial rules or integrations, fabricate data as working functionality, disable RLS, or proceed to another phase without reporting completion evidence and blockers. Provide file changes, SQL migrations, test commands/results and a concise manual UAT checklist. Ask for a decision only where a blocked requirement cannot safely proceed; continue independent work where possible.
