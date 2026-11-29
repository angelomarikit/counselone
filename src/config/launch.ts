/**
 * Production launch switches — single place to turn off pilot/dev UX.
 * Flip flags here when commercial onboarding and messaging are final.
 */

export const LAUNCH_CONFIG = {
  /** Public marketing reflects production SaaS (not pilot). */
  productionMarketing: true,
  /** `/invite/accept` self-service invite signup */
  inviteOnboardingEnabled: false,
  /** Skip “no firm workspace” screen (dev seeding only) */
  pilotSkipNoWorkspaceScreen: false,
  registrationBypassStep1Validation: false,
  /** Trial bar / subscription design-only dev controls on Settings → Subscription */
  hideDevSubscriptionPreview: true,
} as const