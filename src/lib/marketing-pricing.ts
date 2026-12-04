/** Public pricing catalog (PHP) — update amounts here when commercial pricing is approved. */

export type PricingCurrency = 'USD' | 'PHP'

export type BillingFrequency = 'monthly' | 'annual'

export type MarketingPackageId = 'professional' | 'enterprise'

export type MarketingAddonId =
  | 'extra_storage'
  | 'migration_onboarding'
  | 'custom_integrations'
  | 'specialized_implementation'

type Money = Record<PricingCurrency, number>

export const MARKETING_PILOT_LAUNCH = {
  /** Soft-launch first-month pricing (PHP, minor units) through this date inclusive. */
  endsOn: '2027-01-31',
  label: 'Promotional launch price — first month',
  badge: 'Launch promo',
  tagline: 'Promotional launch price — your first month, then standard rates apply.',
  /** Replaces the first-seat price for the first month; additional seats stay at the standard rate. */
  firstMonthMinorByPackage: {
    professional: 99900,
    enterprise: 149000,
  } as Partial<Record<MarketingPackageId, number>>,
} as const

export function isMarketingPilotActive(asOf = new Date()): boolean {
  const end = new Date(`${MARKETING_PILOT_LAUNCH.endsOn}T23:59:59`)
  return asOf <= end
}

export const MARKETING_PRICING_NOTICE = isMarketingPilotActive()
  ? `Promotional launch price: first month from ${formatMarketingMoneyPreview(99900)} (Practice) through ${MARKETING_PILOT_LAUNCH.endsOn}.`
  : 'Published commercial rates — contact us for custom quotations.'

function formatMarketingMoneyPreview(minor: number): string {
  return new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 0 }).format(
    minor / 100,
  )
}

export type MarketingPackage = {
  id: MarketingPackageId
  name: string
  description: string
  /** Price of the first seat per month (minor units). */
  firstSeatPrice: Money
  /** Price of each additional seat per month (minor units). */
  additionalSeatPrice: Money
  featuresHeading: string
  highlights: string[]
  popular?: boolean
}

export type AddonPricing =
  | { kind: 'firm_monthly_range'; min: Money; max: Money }
  | { kind: 'one_time_from'; from: Money }
  | { kind: 'quote'; label: string }

export type MarketingAddon = {
  id: MarketingAddonId
  name: string
  description: string
  pricing: AddonPricing
}

export const MARKETING_PRICING_CATALOG: {
  published: boolean
  currencies: readonly PricingCurrency[]
  annualDiscountPercent: number
  minSeats: number
  maxSeats: number
  packages: MarketingPackage[]
  addons: MarketingAddon[]
} = {
  published: true,
  currencies: ['USD', 'PHP'],
  annualDiscountPercent: 16,
  minSeats: 1,
  maxSeats: 250,
  packages: [
    {
      id: 'professional',
      name: 'Practice',
      description: 'Everything a solo practitioner or small firm needs to run the practice.',
      firstSeatPrice: { USD: 2900, PHP: 149000 },
      additionalSeatPrice: { USD: 1700, PHP: 89000 },
      featuresHeading: 'Included features',
      highlights: [
        'Matter and case management',
        'Client management and intake',
        'Document management',
        'Tasks, deadlines and calendar',
        'Google Calendar and Outlook integration',
        'Timekeeping',
        'Billing, invoicing and collections',
        'Matter expenses and financial tracking',
        'Basic reports and dashboards',
        'Team collaboration and user permissions',
      ],
      popular: true,
    },
    {
      id: 'enterprise',
      name: 'Enterprise',
      description: 'For established firms requiring more advanced management and controls.',
      firstSeatPrice: { USD: 4900, PHP: 249000 },
      additionalSeatPrice: { USD: 2900, PHP: 149000 },
      featuresHeading: 'Everything in Practice, plus:',
      highlights: [
        'Advanced financial and profitability reporting',
        'Advanced user roles and permissions',
        'Multi-team and department management',
        'Advanced workflows and automation',
        'Expanded administrative controls',
        'Priority support',
        'Advanced integrations, where available',
      ],
    },
  ],
  addons: [
    {
      id: 'extra_storage',
      name: 'Additional document storage',
      description: 'Expanded firm document library capacity.',
      pricing: {
        kind: 'firm_monthly_range',
        min: { USD: 900, PHP: 49900 },
        max: { USD: 1500, PHP: 79900 },
      },
    },
    {
      id: 'migration_onboarding',
      name: 'Migration and onboarding',
      description: 'Structured data migration and administrator onboarding sessions.',
      pricing: { kind: 'one_time_from', from: { USD: 9900, PHP: 500000 } },
    },
    {
      id: 'custom_integrations',
      name: 'Custom integrations',
      description: 'Connect CounselOne to the tools your firm already uses.',
      pricing: { kind: 'quote', label: 'Quoted separately' },
    },
    {
      id: 'specialized_implementation',
      name: 'Specialized implementation',
      description: 'Tailored setup and configuration for complex firm requirements.',
      pricing: { kind: 'quote', label: 'Project-based pricing' },
    },
  ],
}

export type PricingSelection = {
  packageId: MarketingPackageId
  seats: number
  addonIds: MarketingAddonId[]
  billing: BillingFrequency
  currency: PricingCurrency
}

export type PricingLine = {
  label: string
  amountMinor: number
  /** Overrides the formatted amount (e.g. "Quoted separately"). */
  display?: string
}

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

/** Human-readable add-on price, e.g. "₱499–₱799 / firm / month". */
export function formatAddonPrice(addon: MarketingAddon, currency: PricingCurrency): string {
  const p = addon.pricing
  if (p.kind === 'firm_monthly_range') {
    return `${formatMinor(p.min[currency], currency)}–${formatMinor(p.max[currency], currency)} / firm / month`
  }
  if (p.kind === 'one_time_from') {
    return `Starting at ${formatMinor(p.from[currency], currency)} one-time`
  }
  return p.label
}

/** Maps legacy/unknown plan ids (e.g. retired "essential") to a current package. */
export function resolveMarketingPackageId(id: string | null | undefined): MarketingPackageId {
  if (id === 'enterprise') return 'enterprise'
  return 'professional'
}

export function getMarketingPackage(id: string | null | undefined): MarketingPackage {
  const resolved = resolveMarketingPackageId(id)
  const { packages } = MARKETING_PRICING_CATALOG
  return packages.find((p) => p.id === resolved) ?? (packages[0] as MarketingPackage)
}

/** Card / hero display: promo first-seat first-month price when launch promo is active (PHP). */
export function getPackagePilotFirstMonthMinor(
  packageId: MarketingPackageId,
  currency: PricingCurrency,
): number | undefined {
  if (currency !== 'PHP' || !isMarketingPilotActive()) return undefined
  return MARKETING_PILOT_LAUNCH.firstMonthMinorByPackage[packageId]
}

export function calculateMarketingPrice(selection: PricingSelection): PricingBreakdown {
  const { addons, annualDiscountPercent } = MARKETING_PRICING_CATALOG
  const currency = selection.currency
  const pkg = getMarketingPackage(selection.packageId)
  const seats = Math.min(
    MARKETING_PRICING_CATALOG.maxSeats,
    Math.max(MARKETING_PRICING_CATALOG.minSeats, selection.seats),
  )

  const lines: PricingLine[] = []
  const pilotMinor =
    selection.billing === 'monthly' ? getPackagePilotFirstMonthMinor(pkg.id, currency) : undefined
  const firstSeatMinor = pilotMinor ?? pkg.firstSeatPrice[currency]
  lines.push({
    label:
      pilotMinor != null
        ? `${pkg.name} first seat — launch promo (first month)`
        : `${pkg.name} — first seat`,
    amountMinor: firstSeatMinor,
  })
  let packageMonthly = firstSeatMinor

  if (seats > 1) {
    const extraSeats = seats - 1
    const extraMinor = pkg.additionalSeatPrice[currency] * extraSeats
    lines.push({
      label: `Additional seats × ${extraSeats}`,
      amountMinor: extraMinor,
    })
    packageMonthly += extraMinor
  }

  let monthlyRecurring = packageMonthly

  for (const addonId of selection.addonIds) {
    const addon = addons.find((a) => a.id === addonId)
    if (!addon) continue
    const p = addon.pricing
    if (p.kind === 'one_time_from') {
      lines.push({
        label: `${addon.name} (one-time, starting at)`,
        amountMinor: p.from[currency],
      })
      continue
    }
    if (p.kind === 'firm_monthly_range') {
      const low = p.min[currency]
      lines.push({
        label: `${addon.name} (from)`,
        amountMinor: low,
        display: `${formatMinor(low, currency)}–${formatMinor(p.max[currency], currency)}`,
      })
      monthlyRecurring += low
      continue
    }
    lines.push({ label: addon.name, amountMinor: 0, display: p.label })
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
