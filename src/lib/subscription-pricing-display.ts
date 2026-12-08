import {
  calculateMarketingPrice,
  formatMarketingMoney,
  getMarketingPackage,
  isMarketingPilotActive,
  MARKETING_PILOT_LAUNCH,
  MARKETING_PRICING_CATALOG,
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
  recurringDetail: string | null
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

  const recurringLabel =
    selection.billing === 'annual'
      ? `${formatMarketingMoney(breakdown.annualRecurringMinor, 'PHP')}/yr`
      : `${formatMarketingMoney(breakdown.monthlyRecurringMinor, 'PHP')}/mo`

  let recurringDetail: string | null = null
  if (selection.billing === 'annual') {
    const discount = MARKETING_PRICING_CATALOG.annualDiscountPercent
    recurringDetail = `Plan rate ${formatMarketingMoney(breakdown.monthlyRecurringMinor, 'PHP')}/seat/mo on the pricing page · ${discount}% annual discount · about ${formatMarketingMoney(breakdown.displayMonthlyMinor, 'PHP')}/mo when paid yearly`
  }

  let pilotNote: string | null = null
  if (selection.billing === 'monthly' && isMarketingPilotActive()) {
    pilotNote = `${MARKETING_PILOT_LAUNCH.label} on the first seat through ${MARKETING_PILOT_LAUNCH.endsOn}. Additional seats bill at the standard per-seat rate.`
  } else if (selection.billing === 'annual' && isMarketingPilotActive()) {
    pilotNote = `Launch promo (₱999 / ₱1,490 first month) applies to monthly billing only. Annual uses standard catalog rates with the annual discount.`
  }

  return {
    selection,
    breakdown,
    planLabel: pkg.name,
    seatSummary,
    recurringLabel,
    recurringDetail,
    pilotNote,
  }
}