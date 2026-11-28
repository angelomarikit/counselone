import type { PricingSelection } from '@/lib/marketing-pricing'

/** Phase 1 UI testing — allows Continue without validating step 1. Disable before production onboarding. */
export const REGISTRATION_BYPASS_STEP1_VALIDATION = false

export const PENDING_PROVISION_KEY = 'counselone:pending-provision'

const PRICING_KEY = 'counselone:reg-pricing'
const DRAFT_KEY = 'counselone:reg-draft'
const TRIAL_PREVIEW_KEY = 'counselone:trial-preview-days'

/** Step 1 fields persisted between steps (never includes passwords). */
export type RegistrationDraft = {
  fullName: string
  email: string
  phone: string
  role: string
  firmName: string
  teamSize: string
  country: string
  currency: 'USD' | 'PHP'
  goals: string
  agreedToTerms: boolean
}

export function loadRegistrationPricing(): PricingSelection | null {
  try {
    const raw = sessionStorage.getItem(PRICING_KEY)
    if (!raw) return null
    return JSON.parse(raw) as PricingSelection
  } catch {
    return null
  }
}

export function saveRegistrationPricing(selection: PricingSelection) {
  sessionStorage.setItem(PRICING_KEY, JSON.stringify(selection))
}

export function loadRegistrationDraft(): Partial<RegistrationDraft> | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY)
    if (!raw) return null
    return JSON.parse(raw) as Partial<RegistrationDraft>
  } catch {
    return null
  }
}

export function saveRegistrationDraft(draft: RegistrationDraft) {
  sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
}

export function clearRegistrationSession() {
  sessionStorage.removeItem(DRAFT_KEY)
  sessionStorage.removeItem(PRICING_KEY)
}

export type TrialPreviewDays = 15 | 10 | 7 | 3 | 1 | 0 | -1 | 'paid'

export function getTrialBarPreviewDays(): TrialPreviewDays | null {
  const raw = sessionStorage.getItem(TRIAL_PREVIEW_KEY)
  if (raw === 'paid') return 'paid'
  if (raw === null) return null
  const n = Number(raw)
  if ([15, 10, 7, 3, 1, 0, -1].includes(n)) return n as TrialPreviewDays
  return null
}

export function setTrialBarPreviewDays(value: TrialPreviewDays | null) {
  if (value === null) sessionStorage.removeItem(TRIAL_PREVIEW_KEY)
  else sessionStorage.setItem(TRIAL_PREVIEW_KEY, String(value))
}