/** Re-enable invite signup at /invite/accept when commercial onboarding returns. */
export const INVITE_ONBOARDING_ENABLED = false

/** Pilot: skip “no firm workspace” empty state; send users straight to platform or firm app. */
export const PILOT_SKIP_NO_WORKSPACE_SCREEN = true

export function getPostLoginPath(isPlatformAdmin: boolean): string {
  return isPlatformAdmin ? '/platform' : '/app'
}