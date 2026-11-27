# Known issues

## Phase 2 (post-audit 2026-11-28)

| ID | Issue | Severity |
|---|---|---|
| KI-P2-01 | Migration apply status unconfirmed | **Blocker** |
| KI-P2-02 | Apply `20251128000002` for status history on matter save | **High** if `000001` already applied |
| KI-P2-06 | `gen_random_bytes` missing on provision/invite | **High** — run `20251128000003_fix_pgcrypto_search_path.sql` |
| KI-P2-03 | No contact edit/archive UI | Medium |
| KI-P2-04 | No `lead_parties` UI — conflict matching limited | Medium |
| KI-P2-05 | Matter activity requires `audit.read` | Low (by design) |

# Known issues — Phase 1

| ID | Issue | Severity | Notes |
|---|---|---|---|
| KI-01 | SQL migrations 002/003 may be missing on project | Blocker for secure UAT | Apply `002` + `003` after `001` |
| KI-01b | Migration apply status unconfirmed | Blocker for sign-off | Confirm in Supabase migration history |
| KI-02 | Invitation email not wired to Resend in-app | Medium | Edge function stub in `supabase/functions/send-invitation-email` |
| KI-03 | Supabase email confirmation may block auto-accept after signup | Medium | Configure Auth settings for dev |
| KI-04 | `user_permission_codes` return type may need adjustment after `gen types` | Low | Regenerate types after migration |
| KI-05 | Vite bundle size warning (>500kB) | Low | Code-split in later phases |