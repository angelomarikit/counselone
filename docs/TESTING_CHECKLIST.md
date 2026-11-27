# CounselOne testing checklist

## Phase 8 re-audit — automated (2026-11-27, second pass)

| Command | Result | Executor |
|---|---|---|
| `npm run build` | **PASS** | Cursor re-audit |
| `npm run lint` | **PASS** (0 errors) | Cursor re-audit |
| Unit / E2E | **N/A** | No test scripts in `package.json` |

### Static review (Phases 1–8 + in-phase UX)

| Area | Result | Notes |
|---|---|---|
| Router: all firm modules | **PASS** | Includes `calendar` → `LegalCalendarPanel` |
| Ph 8 `practice-groups`, `governance` | **PASS** | Real pages; RPC-only writes on new tables |
| Matter create (case form) | **PASS** (build) | Requires **`20251204000001`** on DB |
| Legal calendar | **PASS** (build) | Import/Sync = **placeholder** (not complete) |
| Nav permissions | **PASS** | Governance OR `team.manage` |
| Broken imports | **PASS** | |
| Duplicate calendar UIs | **OK** | Firm page = `LegalCalendarPanel`; matter tab = `DeadlinePanel` |
| Pagination | **PARTIAL** | Matters register paginated; many desks use query limits |
| Console / browser | **NOT RUN** | Needs Supabase env |
| Two-firm security | **NOT RUN** | Manual UAT |

### Bugs found / fixed (cumulative Ph 8 audits)

| Bug | Severity | Resolution |
|---|---|---|
| Team `roles.length` undefined | High | `team-panel.tsx` |
| Governance nav permission | Low | `permissionsAny` |
| Permission cache after roles | Medium | Query invalidation |
| Calendar `Date()` lint/purity | Low | `useSyncExternalStore` (re-audit) |
| Stale Ph 8 `PendingModulePage` doc | Doc | Corrected |

### Placeholders (must not sign off as complete)

| Feature | UI label | Actual |
|---|---|---|
| Calendar import | Import button | Info message only |
| Calendar sync tab | Removed (pilot); ICS export in header | E07 / Google later |
| AI client role | Badge on matter form | No backend auto-detect |

### UI/UX (static)

| Screen | Result |
|---|---|
| Practice Groups / Governance | Hero + desks |
| Matter create | Multi-section case form |
| Legal Calendar | Hero, tabs, month grid, sidebar |
| Team / Settings | Prior polish |

---

## Phase 8 manual UAT (product owner — **required**)

**Prerequisites:** Migrations through **`20251204000001_matter_case_fields.sql`** (after Phase 8 governance + Phase 7 fix if needed).

### Practice groups & governance

- [ ] Office → group → members → matter assign; refresh persists
- [ ] Group scope + restricted matter access
- [ ] `set_membership_roles`; permissions refresh
- [ ] Audit events for practice/governance

### Matter case create (new)

- [ ] **New case** — all sections visible; litigation shows court block
- [ ] Person/company/existing contacts link to `matter_parties`
- [ ] Lead lawyer / paralegal → `matter_members` + `responsible_user_id`
- [ ] Refresh — matter row + parties persist (**after migration 04000001**)
- [ ] Without `matter.create` / `contact.create` — UI/RPC blocked

### Legal calendar (new)

- [ ] Month grid, Today, tab filters (court / filing / tasks)
- [ ] Add event modal → dot on grid + sidebar
- [ ] All cases / urgency filters
- [ ] CSV and ICS download
- [ ] Confirm Import/Sync show placeholder (not OAuth)

### Regression

- [ ] Ph 7 trust (post `20251202000002`)
- [ ] Matter workspace eight tabs
- [ ] Funds, retainers, reports, billing stack

### Security

- [ ] Firm B cannot read Firm A calendar/practice data
- [ ] Direct URL to restricted matter blocked

### Responsive

- [ ] Matter create, calendar, practice groups on mobile width

### Sign-off

| Role | Ph 8 |
|---|---|
| Product owner | **Pending** |

---

## Phase 7 manual UAT (product owner — **required**)

**Prerequisites:** Through **`20251202000002`** (or corrected `20251202000001`).

### Client funds / trust

- [ ] Deposit, apply to invoice, refund, insufficient disburse block

### Retainers

- [ ] Agreement, allocate time, over-allowance error

### Reports / security / regression

- [ ] See prior checklist sections below (unchanged)

### Sign-off

| Role | Ph 7 |
|---|---|
| Product owner | **Pending** |
| Accounting / trust (§11) | **Pending** |

---

## Phase 7 full audit — automated (2026-11-27)

| Command | Result |
|---|---|
| `npm run build` | **PASS** |
| `npm run lint` | **PASS** (0 errors, 7 warnings) |

### Bugs (Phase 7)

| Bug | Resolution |
|---|---|
| `post_client_fund_entry` | `20251202000002` |

---

## Phase 6 manual UAT (product owner — **required**)

**Prerequisites:** `20251201000001_phase6_expenses_cashbook.sql`.

See expenses, billing, cashbook, reports, security sections in repo history or expand when running UAT.

### Sign-off

| Role | Ph 6 |
|---|---|
| Product owner | **Pending** |

---

## Phase 5 and earlier manual UAT

Still required if not signed off.

---

## Platform Ops MVP — manual UAT (operator console)

**Prerequisites:** migration **`20251206000001_platform_subscription_profiles.sql`**; test user in `platform_admins`.

| # | Step | Expected |
|---|---|---|
| 1 | Sign in as platform admin → open `/platform` | Dashboard KPIs + links; no firm matter routes in nav |
| 2 | Open **Firms** | Directory lists tenants with seats / account type |
| 3 | Open a firm → **Overview** | Firm metadata + subscription summary |
| 4 | **Members** tab | Membership list (email, roles); no matter content |
| 5 | **Subscription** tab → change account type / seats → Save | Success; audit `platform.subscription_updated` (optional DB check) |
| 6 | As firm user with `settings.read` → `/app/:firmId/subscription` | Values match operator edit after refresh |
| 7 | **Provision** → create firm | `provision_firm` still works; invite link shown |
| 8 | Sign in as non–platform-admin | `/platform` blocked; RPCs return `platform_admin_required` |

**Automated (2026-11-27):** `npm run build` **PASS**, `npm run lint` **PASS** after Platform Ops UI.

### Sign-off

| Role | Platform Ops MVP |
|---|---|
| Product owner | **Pending** |