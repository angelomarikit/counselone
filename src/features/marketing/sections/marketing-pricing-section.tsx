import { useMemo } from 'react'
import { ArrowRight, Minus, Plus } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { MarketingSection, SectionEyebrow, SectionTitle } from '@/features/marketing/components/marketing-section'
import {
  MARKETING_PRICING_CATALOG,
  MARKETING_PRICING_NOTICE,
  type MarketingAddonId,
  type MarketingPackageId,
  type PricingCurrency,
  type PricingSelection,
  calculateMarketingPrice,
  formatMarketingMoney,
} from '@/lib/marketing-pricing'
import { cn } from '@/lib/utils'

export function MarketingPricingSection({
  selection,
  onChange,
  onRequestPlan,
  onBookDemo,
}: {
  selection: PricingSelection
  onChange: (next: PricingSelection) => void
  onRequestPlan: () => void
  onBookDemo: () => void
}) {
  const breakdown = useMemo(() => calculateMarketingPrice(selection), [selection])
  const { packages, addons, annualDiscountPercent } = MARKETING_PRICING_CATALOG

  const setSeats = (delta: number) => {
    const next = Math.min(
      MARKETING_PRICING_CATALOG.maxSeats,
      Math.max(MARKETING_PRICING_CATALOG.minSeats, selection.seats + delta),
    )
    onChange({ ...selection, seats: next })
  }

  const toggleAddon = (id: MarketingAddonId) => {
    const has = selection.addonIds.includes(id)
    onChange({
      ...selection,
      addonIds: has ? selection.addonIds.filter((x) => x !== id) : [...selection.addonIds, id],
    })
  }

  return (
    <MarketingSection id="pricing" className="bg-warm-ivory py-16 md:py-24" innerClassName="space-y-8">
      <div className="grid gap-10 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)_minmax(280px,360px)] xl:items-start">
        <div className="space-y-4">
          <SectionEyebrow>/ Flexible pricing</SectionEyebrow>
          <SectionTitle>Build your CounselOne plan and see your price instantly</SectionTitle>
          <p className="text-sm leading-relaxed text-slate-teal">
            Customize seats, capabilities, and billing frequency. Published commercial rates are provided on quotation.
          </p>
          <ul className="space-y-2 text-sm text-midnight-navy/90">
            <li>Transparent itemized breakdown</li>
            <li>Seat-based licensing</li>
            <li>Monthly or annual billing options</li>
          </ul>
        </div>

        <div className="space-y-5 rounded-2xl border border-border bg-surface p-5 shadow-(--shadow-card) md:p-6">
          <Alert variant="warning" className="text-xs">
            {MARKETING_PRICING_NOTICE}
          </Alert>

          <div>
            <p className="mb-2 text-xs font-semibold text-midnight-navy">Choose a package</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {packages.map((pkg) => {
                const selected = selection.packageId === pkg.id
                const price = pkg.monthlyPrice[selection.currency]
                return (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => onChange({ ...selection, packageId: pkg.id as MarketingPackageId })}
                    className={cn(
                      'rounded-xl border p-3 text-left transition-shadow',
                      selected ? 'border-muted-gold ring-2 ring-muted-gold/30' : 'border-border hover:border-slate-teal/40',
                    )}
                  >
                    {'popular' in pkg && pkg.popular ? (
                      <span className="mb-1 inline-block rounded-full bg-muted-gold/15 px-2 py-0.5 text-[10px] font-semibold text-muted-gold">
                        Most popular
                      </span>
                    ) : null}
                    <p className="font-display text-sm font-semibold text-midnight-navy">{pkg.name}</p>
                    <p className="mt-1 text-[11px] text-muted">{pkg.description}</p>
                    <p className="mt-2 text-sm font-semibold text-slate-teal">
                      {formatMarketingMoney(price, selection.currency)}
                      <span className="text-[10px] font-normal text-muted"> / seat / mo</span>
                    </p>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div>
              <p className="text-xs font-semibold text-midnight-navy">Seats</p>
              <div className="mt-1 flex items-center gap-2">
                <button type="button" className="rounded-md border border-border p-2" onClick={() => setSeats(-1)} aria-label="Decrease seats">
                  <Minus className="h-4 w-4" />
                </button>
                <input
                  type="number"
                  min={MARKETING_PRICING_CATALOG.minSeats}
                  max={MARKETING_PRICING_CATALOG.maxSeats}
                  value={selection.seats}
                  onChange={(e) =>
                    onChange({ ...selection, seats: Number(e.target.value) || MARKETING_PRICING_CATALOG.minSeats })
                  }
                  className="h-10 w-16 rounded-md border border-border text-center text-sm"
                />
                <button type="button" className="rounded-md border border-border p-2" onClick={() => setSeats(1)} aria-label="Increase seats">
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold text-midnight-navy">Billing</p>
              <div className="mt-1 flex rounded-lg border border-border p-0.5">
                {(['monthly', 'annual'] as const).map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => onChange({ ...selection, billing: b })}
                    className={cn(
                      'rounded-md px-3 py-1.5 text-xs font-medium capitalize',
                      selection.billing === b ? 'bg-midnight-navy text-white' : 'text-midnight-navy',
                    )}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold text-midnight-navy">Currency</p>
              <select
                className="mt-1 h-10 rounded-md border border-border px-2 text-sm"
                value={selection.currency}
                onChange={(e) => onChange({ ...selection, currency: e.target.value as PricingCurrency })}
              >
                {MARKETING_PRICING_CATALOG.currencies.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold text-midnight-navy">Optional add-ons</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {addons.map((addon) => (
                <label
                  key={addon.id}
                  className={cn(
                    'flex cursor-pointer gap-2 rounded-lg border p-3 text-sm',
                    selection.addonIds.includes(addon.id) ? 'border-slate-teal bg-warm-ivory/50' : 'border-border',
                  )}
                >
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={selection.addonIds.includes(addon.id)}
                    onChange={() => toggleAddon(addon.id)}
                  />
                  <span>
                    <span className="font-medium text-midnight-navy">{addon.name}</span>
                    <span className="block text-[11px] text-muted">{addon.description}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>
        </div>

        <aside className="relative overflow-hidden rounded-2xl bg-midnight-navy p-6 text-warm-ivory shadow-(--shadow-elevated)">
          <img
            src="/marketing/architecture/columns-dark.jpg"
            alt=""
            className="pointer-events-none absolute top-0 right-0 h-24 w-32 object-cover object-right opacity-40"
            loading="lazy"
          />
          <p className="relative font-display text-lg font-semibold">Estimated Total</p>
          <ul className="mt-4 space-y-2 border-b border-white/10 pb-4 text-sm text-warm-ivory/85">
            {breakdown.lines.map((line) => (
              <li key={line.label} className="flex justify-between gap-2">
                <span>{line.label}</span>
                <span>{formatMarketingMoney(line.amountMinor, selection.currency)}</span>
              </li>
            ))}
          </ul>
          {selection.billing === 'annual' && breakdown.annualSavingsMinor > 0 ? (
            <p className="mt-3 rounded-full bg-slate-teal/40 px-2 py-1 text-center text-[11px]">
              Save {formatMarketingMoney(breakdown.annualSavingsMinor, selection.currency)} ({annualDiscountPercent}% annual)
            </p>
          ) : null}
          <p className="mt-4 font-display text-2xl font-semibold text-muted-gold">
            {formatMarketingMoney(breakdown.firstPeriodMinor, selection.currency)}
            <span className="text-sm font-normal text-warm-ivory/70">
              {selection.billing === 'annual' ? ' / year' : ' / month'}
            </span>
          </p>
          <p className="mt-1 text-xs text-warm-ivory/70">
            Est. monthly equivalent: {formatMarketingMoney(breakdown.displayMonthlyMinor, selection.currency)}
          </p>
          <button
            type="button"
            onClick={onRequestPlan}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-muted-gold py-3 text-sm font-medium text-white hover:bg-[#a68850]"
          >
            Start with this plan <ArrowRight className="h-4 w-4" />
          </button>
          <button type="button" onClick={onBookDemo} className="mt-2 w-full text-sm text-warm-ivory/80 underline">
            Book a Demo
          </button>
        </aside>
      </div>
    </MarketingSection>
  )
}