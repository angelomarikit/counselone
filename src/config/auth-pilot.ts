/** Re-enable invite signup at /invite/accept when commercial onboarding returns. */
export const INVITE_ONBOARDING_ENABLED = false

export function getPostLoginPath(isPlatformAdmin: boolean): string {
  return isPlatformAdmin ? '/platform' : '/app'
}