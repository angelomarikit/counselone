import { AcceptInvitePage } from '@/pages/auth/accept-invite-page'
import { OnboardingPausedPage } from '@/pages/auth/onboarding-paused-page'
import { INVITE_ONBOARDING_ENABLED } from '@/config/auth-pilot'

export function InviteAcceptEntry() {
  if (INVITE_ONBOARDING_ENABLED) return <AcceptInvitePage />
  return <OnboardingPausedPage />
}