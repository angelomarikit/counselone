import {
  calculateMarketingPrice,
  formatMarketingMoney,
  getMarketingPackage,
  isMarketingPilotActive,
  MARKETING_PILOT_LAUNCH,
  type PricingBreakdown,
  type PricingSelection,
} from '@/lib/marketing-pricing'
import { normalizeSubscriptionPlan, parseSelectedAddons } from '@/lib/plan-entitlements'

export type FirmSubscriptionPricingInput = {
  subscription_plan?: string | null
  seat_limit?: number
  selected_addons?: unknown
  billing_interval?: string | null
}

export function firmSubscriptionPricingSelection(sub: FirmSubscriptionPricingInput): PricingSelection {
  return {
    packageId: normalizeSubscriptionPlan(sub.subscription_plan),
    seats: Math.max(1, sub.seat_limit ?? 1),
    addonIds: parseSelectedAddons(sub.selected_addons),
    billing: sub.billing_interval === 'annual' ? 'annual' : 'monthly',
    currency: 'PHP',
  }
}

export type FirmSubscriptionPricingSummary = {
  selection: PricingSelection
  breakdown: PricingBreakdown
  planLabel: string
  seatSummary: string
  recurringLabel: string
  pilotNote: string | null
}

/** In-app subscription page — same math as marketing checkout (`calculateMarketingPrice`). */
export function summarizeFirmSubscriptionPricing(sub: FirmSubscriptionPricingInput): FirmSubscriptionPricingSummary {
  const selection = firmSubscriptionPricingSelection(sub)
  const breakdown = calculateMarketingPrice(selection)
  const pkg = getMarketingPackage(selection.packageId)
  const billingLabel = selection.billing === 'annual' ? 'annual' : 'monthly'

  const seatSummary =
    selection.seats === 1
      ? `1 licensed seat · ${pkg.name} (${billingLabel})`
      : `${selection.seats} licensed seats · ${pkg.name} (${billingLabel})`

  const recurringLabel = `${formatMarketingMoney(breakdown.displayMonthlyMinor, 'PHP')}/mo`

  let pilotNote: string | null = null
  if (selection.billing === 'monthly' && isMarketingPilotActive()) {
    pilotNote = `${MARKETING_PILOT_LAUNCH.label} on the first seat through ${MARKETING_PILOT_LAUNCH.endsOn}. Additional seats bill at the standard per-seat rate.`
  }

  return {
    selection,
    breakdown,
    planLabel: pkg.name,
    seatSummary,
    recurringLabel,
    pilotNote,
  }
}