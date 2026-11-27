# UAT test accounts (pilot login)

Pilot testers sign in at **`/login` only**. Registration and `/invite/accept` are paused (`INVITE_ONBOARDING_ENABLED = false` in [`src/config/auth-pilot.ts`](../src/config/auth-pilot.ts)).

**Never commit** `SUPABASE_SERVICE_ROLE_KEY` or share production passwords in git.

## Suggested accounts (after seeding)

| Role | Email | Default password (you set via env) | Lands after login |
|------|--------|-----------------------------------|-------------------|
| Platform admin | `platform.admin@counselone.test` | `CounselOne-Test-2026!` | `/platform` → **Firms** → subscription tab |
| Firm user | `firm.user@counselone.test` | `CounselOne-Test-2026!` | `/app` → **`angelo-marikit`** workspace |

Rotate passwords before any non-pilot audience uses the app.

## Prerequisites

1. Supabase migrations applied (through `20251206000001_platform_subscription_profiles.sql` for operator subscription UI).
2. Firm exists with slug **`angelo-marikit`** (or change `TEST_FIRM_SLUG` when seeding the firm user).
3. [`.env.local`](../.env.local) includes:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (for seed scripts only)

## Create platform admin

```powershell
$env:TEST_ADMIN_EMAIL="platform.admin@counselone.test"
$env:TEST_ADMIN_PASSWORD="CounselOne-Test-2026!"
npm run seed:admin
```

See also [TEST_ADMIN_SETUP.md](./TEST_ADMIN_SETUP.md).

## Create firm workspace user

```powershell
$env:TEST_FIRM_USER_EMAIL="firm.user@counselone.test"
$env:TEST_FIRM_USER_PASSWORD="CounselOne-Test-2026!"
$env:TEST_FIRM_SLUG="angelo-marikit"
$env:TEST_FIRM_ROLE="managing_partner"
npm run seed:firm-user
```

Optional: use `TEST_FIRM_ROLE=attorney` for a less-privileged tester.

## UAT: subscription visibility

1. Sign in as **platform admin** → **Firms** → open **angelo-marikit** → **Subscription** → edit profile → Save.
2. Sign out → sign in as **firm user** → **Subscription** in firm sidebar → values match after refresh.

## Verify access boundaries

| Action | Firm user | Platform admin |
|--------|-----------|----------------|
| `/platform` | Blocked | Allowed |
| `/app/angelo-marikit` | Allowed (if member) | Allowed only if also a firm member |
| `/invite/accept` | “Onboarding paused” | Same |

## Re-enable invitations later

Set `INVITE_ONBOARDING_ENABLED` to `true` in `src/config/auth-pilot.ts` and restore forgot-password route in `router.tsx` if needed.