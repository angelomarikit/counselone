/** Public pricing catalog (PHP) — update amounts here when commercial pricing is approved. */

export type PricingCurrency = 'USD' | 'PHP'

export type BillingFrequency = 'monthly' | 'annual'

export type AddonBilling = 'per_seat' | 'firm_monthly' | 'one_time'

export type MarketingPackageId = 'essential' | 'professional' | 'enterprise'

export type MarketingAddonId = 'advanced_reporting' | 'extra_storage' | 'integrations_plus' | 'migration_onboarding'

export const MARKETING_PRICING_NOTICE =
  'Sample pricing shown for demonstration and layout testing only. Contact us for published commercial rates.'

export const MARKETING_PRICING_CATALOG = {
  published: false,
  currencies: ['USD', 'PHP'] as const satisfies readonly PricingCurrency[],
  annualDiscountPercent: 16,
  minSeats: 1,
  maxSeats: 250,
  packages: [
    {
      id: 'essential' as const,
      name: 'Essential',
      description: 'Core matter, document, and team workflows for growing firms.',
      monthlyPrice: { USD: 4900, PHP: 279900 },
      highlights: ['Matters & documents', 'Tasks & calendar', 'Team permissions'],
    },
    {
      id: 'professional' as const,
      name: 'Professional',
      description: 'Financial operations and reporting for active practices.',
      monthlyPrice: { USD: 7900, PHP: 449900 },
      highlights: ['Time & billing', 'Trust accounts', 'Multi-currency'],
      popular: true,
    },
    {
      id: 'enterprise' as const,
      name: 'Enterprise',
      description: 'Governance, integrations, and multi-team configuration.',
      monthlyPrice: { USD: 12900, PHP: 749900 },
      highlights: ['Practice groups', 'Audit history', 'Priority onboarding'],
    },
  ],
  addons: [
    {
      id: 'advanced_reporting' as const,
      name: 'Advanced Reporting',
      description: 'Extended firm and matter profitability reporting.',
      billing: 'per_seat' as AddonBilling,
      monthlyPrice: { USD: 500, PHP: 29900 },
    },
    {
      id: 'extra_storage' as const,
      name: 'Additional Document Storage',
      description: 'Expanded firm document library capacity.',
      billing: 'firm_monthly' as AddonBilling,
      monthlyPrice: { USD: 2900, PHP: 169900 },
    },
    {
      id: 'integrations_plus' as const,
      name: 'Calendar Integrations',
      description: 'Google Calendar and Microsoft Outlook export sync.',
      billing: 'per_seat' as AddonBilling,
      monthlyPrice: { USD: 900, PHP: 49900 },
      available: true,
    },
    {
      id: 'migration_onboarding' as const,
      name: 'Migration & Onboarding',
      description: 'Structured data migration and administrator onboarding sessions.',
      billing: 'one_time' as AddonBilling,
      oneTimePrice: { USD: 250000, PHP: 14990000 },
    },
  ],
} as const

export type PricingSelection = {
  packageId: MarketingPackageId
  seats: number
  addonIds: MarketingAddonId[]
  billing: BillingFrequency
  currency: PricingCurrency
}

export type PricingLine = { label: string; amountMinor: number }

export type PricingBreakdown = {
  currency: PricingCurrency
  lines: PricingLine[]
  monthlyRecurringMinor: number
  annualRecurringMinor: number
  annualSavingsMinor: number
  oneTimeMinor: number
  firstPeriodMinor: number
  displayMonthlyMinor: number
}

function formatMinor(amount: number, currency: PricingCurrency): string {
  const value = amount / 100
  const locale = currency === 'PHP' ? 'en-PH' : 'en-US'
  return new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 0 }).format(value)
}

export { formatMinor as formatMarketingMoney }

export function calculateMarketingPrice(selection: PricingSelection): PricingBreakdown {
  const { packages, addons, annualDiscountPercent } = MARKETING_PRICING_CATALOG
  const currency = selection.currency
  const pkg = packages.find((p) => p.id === selection.packageId)!
  const seats = Math.min(
    MARKETING_PRICING_CATALOG.maxSeats,
    Math.max(MARKETING_PRICING_CATALOG.minSeats, selection.seats),
  )

  const lines: PricingLine[] = []
  const packageMonthly = pkg.monthlyPrice[currency] * seats
  lines.push({
    label: `${pkg.name} (${seats} seat${seats === 1 ? '' : 's'})`,
    amountMinor: packageMonthly,
  })

  let monthlyRecurring = packageMonthly

  for (const addonId of selection.addonIds) {
    const addon = addons.find((a) => a.id === addonId)
    if (!addon) continue
    if (addon.billing === 'one_time') {
      const amount = 'oneTimePrice' in addon ? addon.oneTimePrice[currency] : 0
      lines.push({ label: `${addon.name} (one-time)`, amountMinor: amount })
      continue
    }
    const unit = 'monthlyPrice' in addon ? addon.monthlyPrice[currency] : 0
    const amount = addon.billing === 'per_seat' ? unit * seats : unit
    lines.push({
      label: addon.billing === 'per_seat' ? `${addon.name} × ${seats}` : addon.name,
      amountMinor: amount,
    })
    monthlyRecurring += amount
  }

  const annualBeforeDiscount = monthlyRecurring * 12
  const annualSavings = Math.round((annualBeforeDiscount * annualDiscountPercent) / 100)
  const annualRecurring = annualBeforeDiscount - annualSavings

  const oneTimeMinor = lines
    .filter((l) => l.label.includes('one-time'))
    .reduce((sum, l) => sum + l.amountMinor, 0)

  const recurringLines = lines.filter((l) => !l.label.includes('one-time'))
  const monthlyFromLines = recurringLines.reduce((sum, l) => sum + l.amountMinor, 0)

  const firstPeriodMinor =
    selection.billing === 'annual' ? annualRecurring + oneTimeMinor : monthlyFromLines + oneTimeMinor

  const displayMonthlyMinor =
    selection.billing === 'annual' ? Math.round(annualRecurring / 12) : monthlyFromLines

  return {
    currency,
    lines,
    monthlyRecurringMinor: monthlyFromLines,
    annualRecurringMinor: annualRecurring,
    annualSavingsMinor: selection.billing === 'annual' ? annualSavings : 0,
    oneTimeMinor,
    firstPeriodMinor,
    displayMonthlyMinor,
  }
}