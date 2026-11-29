import { LAUNCH_CONFIG } from '@/config/launch'

export const INVITE_ONBOARDING_ENABLED = LAUNCH_CONFIG.inviteOnboardingEnabled
export const PILOT_SKIP_NO_WORKSPACE_SCREEN = LAUNCH_CONFIG.pilotSkipNoWorkspaceScreen

export function getPostLoginPath(isPlatformAdmin: boolean): string {
  return isPlatformAdmin ? '/platform' : '/app'
}