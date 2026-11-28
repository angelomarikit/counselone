import {
  calculateMarketingPrice,
  type PricingSelection,
} from '@/lib/marketing-pricing'
import {
  clearRegistrationSession,
  loadRegistrationDraft,
  loadRegistrationPricing,
  PENDING_PROVISION_KEY,
  type RegistrationDraft,
} from '@/lib/registration-session'
import type { RegistrationStepOneValues } from '@/features/registration/registration-schema'
import { supabase } from '@/lib/supabase'

export type RegistrationSubmitInput = {
  account: RegistrationStepOneValues
  pricing: PricingSelection
}

export type RegistrationSubmitResult =
  | { status: 'provisioned'; firmId: string; trialEndsAt: string | null }
  | { status: 'verify_email'; email: string }
  | { status: 'existing_account' }

function buildPricingSnapshot(pricing: PricingSelection) {
  return {
    selection: pricing,
    breakdown: calculateMarketingPrice(pricing),
  }
}

export async function submitSelfServiceRegistration({
  account,
  pricing,
}: RegistrationSubmitInput): Promise<RegistrationSubmitResult> {
  const email = account.email.trim().toLowerCase()

  const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
    email,
    password: account.password,
    options: {
      data: {
        full_name: account.fullName.trim(),
        registration_source: 'self_service_trial',
      },
    },
  })

  if (signUpError) {
    const msg = signUpError.message.toLowerCase()
    if (msg.includes('already registered') || msg.includes('already been registered')) {
      return { status: 'existing_account' }
    }
    throw signUpError
  }

  if (!signUpData.session) {
    sessionStorage.setItem(PENDING_PROVISION_KEY, '1')
    return { status: 'verify_email', email }
  }

  const provisioned = await provisionTrialWorkspace(account, pricing)
  clearRegistrationSession()
  sessionStorage.removeItem(PENDING_PROVISION_KEY)
  return provisioned
}

export async function provisionTrialWorkspace(
  account: RegistrationStepOneValues | RegistrationDraft,
  pricing: PricingSelection,
): Promise<RegistrationSubmitResult & { status: 'provisioned' }> {
  const profile =
    'password' in account
      ? (() => {
          const { password: _p, confirmPassword: _c, agreedToTerms: _a, phone, goals, ...rest } =
            account as RegistrationStepOneValues
          return { ...rest, phone: phone ?? '', goals: goals ?? '' }
        })()
      : {
          fullName: account.fullName,
          email: account.email,
          phone: account.phone ?? '',
          role: account.role,
          firmName: account.firmName,
          teamSize: account.teamSize,
          country: account.country,
          currency: account.currency,
          goals: account.goals ?? '',
        }

  const { data, error } = await supabase.rpc('provision_self_service_trial_workspace', {
    p_firm_name: profile.firmName,
    p_full_name: profile.fullName,
    p_phone: profile.phone || null,
    p_job_title: profile.role,
    p_country: profile.country,
    p_team_size: profile.teamSize,
    p_goals: profile.goals || null,
    p_subscription_plan: pricing.packageId,
    p_seat_limit: pricing.seats,
    p_billing_interval: pricing.billing,
    p_subscription_currency: pricing.currency,
    p_selected_addons: pricing.addonIds,
    p_pricing_snapshot: buildPricingSnapshot(pricing),
    p_timezone: profile.country === 'Philippines' ? 'Asia/Manila' : 'UTC',
  })

  if (error) {
    if (error.message.includes('email_not_verified')) {
      sessionStorage.setItem(PENDING_PROVISION_KEY, '1')
      throw new Error('Verify your email address, then open this page again to finish setting up your trial workspace.')
    }
    throw error
  }

  const payload = data as {
    firm_id?: string
    trial_ends_at?: string | null
  }

  if (!payload.firm_id) {
    throw new Error('Workspace provisioning did not return a firm id.')
  }

  return {
    status: 'provisioned',
    firmId: payload.firm_id,
    trialEndsAt: payload.trial_ends_at ?? null,
  }
}

export async function resumePendingTrialProvisioning(): Promise<RegistrationSubmitResult | null> {
  if (sessionStorage.getItem(PENDING_PROVISION_KEY) !== '1') return null

  const { data: sessionData } = await supabase.auth.getSession()
  if (!sessionData.session) return null

  const draft = loadRegistrationDraft()
  const pricing = loadRegistrationPricing()
  if (!draft?.firmName || !draft.fullName || !pricing) {
    return null
  }

  const result = await provisionTrialWorkspace(draft as RegistrationDraft, pricing)
  clearRegistrationSession()
  sessionStorage.removeItem(PENDING_PROVISION_KEY)
  return result
}