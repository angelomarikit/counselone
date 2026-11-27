# CounselOne — Implementation Status

**Last updated:** 2026-11-27 (Revision 001 Phases A–C + Platform Ops MVP)  
**Current phase:** 8 — **Overall status:** MVP in repo + in-phase UX (matter create, legal calendar); **approval blocked on migrations + UAT**  
**Parallel track:** **Platform Ops MVP** (operator console at `/platform`) — implemented in repo; requires migration **`20251206000001_platform_subscription_profiles.sql`**

---

## Platform Ops MVP (parallel — not a product phase)

| Deliverable | Status | Notes |
|---|---|---|
| `firm_subscription_profiles` + RLS | **In repo** | Migration `20251206000001` |
| RPCs `get_firm_subscription`, `platform_list_firms`, `platform_get_firm`, `platform_upsert_firm_subscription` | **In repo** | Platform-admin gated |
| Routes `/platform`, `/platform/firms`, `/platform/firms/:id`, `/platform/provision` | **Implemented** | `PlatformShell` nav |
| Firm tenant subscription page DB-driven | **Implemented** | `SubscriptionPanel` → `get_firm_subscription` |
| Xendit checkout / webhooks | **Deferred** | UI placeholders only |

**Security:** Platform operators do not get matter/document routes under `/platform`. Operator writes go through SECURITY DEFINER RPCs + `log_audit_event` (`platform.subscription_updated`).

---

## Phase 8 re-audit summary (2026-11-27, second pass)

| Gate | Result |
|---|---|
| `npm run build` (`tsc -b` + Vite prod) | **PASS** |
| `npm run lint` (oxlint) | **PASS** — 0 errors, ~8–10 warnings (fast-refresh, auth memoization, RHF `watch`) |
| Unit / integration / E2E | **N/A** — no test scripts in `package.json` |
| Runtime browser UAT | **NOT RUN** |
| Phase 8 ready for owner approval | **NO** |

### In-phase UX (still Phase 8 gate — not Phase 9)

| Deliverable | Status | Notes |
|---|---|---|
| Matter create/edit (Revision 001 Phase A) | **Implemented** | Matter terminology, `case_title`, conditional **Case details**; migrations **`20251204000001`** + **`20251208000001`** |
| Multi-currency (Revision 001 Phase B) | **Implemented** | Migration **`20251209000001`**; per-currency UI filters; mixed-currency invoice guard |
| Calendar OAuth/sync (Revision 001 Phase C) | **Implemented (blocked on creds)** | Migration **`20251210000001`** + Edge Functions; live sync **unverified** |
| **Legal Calendar** page (M03 partial) | **Implemented** | `LegalCalendarPanel`; matter tab still uses `DeadlinePanel` |
| Calendar **Import** | **Planned** | ICS/CSV export works; ICS import still not built |
| Calendar **Google/Outlook sync** | **Implemented (config required)** | Settings → Calendar integrations; outbound sync via Edge |

### Fixes applied (this re-audit)

| Issue | Fix |
|---|---|
| Calendar lint: impure `Date()` during render | `useSyncExternalStore` for “today” anchor in `legal-calendar-panel.tsx` |

### Prior audit fixes (still in effect)

| Issue | Fix |
|---|---|
| Governance nav vs `team.manage` | `permissionsAny` + sidebar OR |
| Stale permissions after role change | Invalidate `['permissions', firmId]` |
| Firm Settings governance link | `team.manage` **or** `governance.read` |
| Team `roles.length` crash | Normalize roles in `team-panel.tsx` |

### Requirements traceability (Phase 8 + in-scope modules)

| Requirement | Status | Notes |
|---|---|---|
| **E01** offices / practice groups / matter assign | **MVP done** | `/practice-groups`, RPCs, `user_can_access_matter` |
| **E02** templates / versioning | **Deferred** | Not complete |
| **M09** governance MVP | **Partial** | System roles, matter team, restricted |
| **M01** matter create w/ court, team, parties | **Partial** | Phase A form + overview parity; practice area removed from matter UI only |
| **M03** legal calendar UX | **Partial** | Month grid + tabs; Wk/Day are list-style; sync deferred |
| **§15** `/team` vs `/practice-groups` | **Partial** | Documented split |
| **§18** two-firm / restricted | **NOT VERIFIED** | Needs live UAT |

### Verified (static / build)

- All firm module routes in `router.tsx` resolve to real pages (no `PendingModulePage` in router).
- Phase 8: `practice-groups`, `governance` + permissions/RLS/RPC pattern unchanged and build-clean.
- Matter create: RPC `next_matter_reference`, insert `matters`, `matter_parties`, `matter_members`; permission gates on `matter.create`, `contact.create`.
- Calendar: read `calendar_events` + optional `tasks`; create via `create_calendar_event` RPC; CSV/ICS client export.
- Ph 7–8 financial/governance writes remain RPC + security definer.
- Types: `database.ts` includes Phase 8 + matter case fields.

### Not verified / remaining

| Item | Severity |
|---|---|
| Create matter without migration `20251204000001` | **Fails at insert** until migration applied |
| Calendar import / external sync | Placeholder only |
| Client-role → auto deadlines | **Not implemented** (copy only on form) |
| Ph 6–8 owner sign-off | **Pending** |
| Cross-tenant UAT | **Not run** |
| Runtime console / responsive | **Not run** |

---

## Database migrations (apply in order)

1. Phase 1–7 (include **`20251202000002`** if trust RPC fix needed)  
2. **`20251203000001_phase8_practice_governance.sql`**  
3. **`20251204000001_matter_case_fields.sql`** (matter case create fields)  
4. **`20251205000001_firm_default_currency_php.sql`** (firm default PHP)  
5. **`20251206000001_platform_subscription_profiles.sql`** (Platform Ops subscription profiles + operator RPCs)

**Total in repo:** 23 migration files.

---

## Phase 8 delivery reference

| Area | Status |
|---|---|
| `offices`, `practice_groups`, `practice_group_members` | Migration `20251203000001` |
| `user_can_access_matter` practice scope | Same migration |
| Governance + practice RPCs | Same migration |
| `CURRENT_PHASE = 8` | `navigation.ts` |

**Phases 1–7:** in repo; owner UAT **pending** where unsigned.

---

## Phase 7 (reference)

Trust/retainers — apply `20251202000002` when applicable.