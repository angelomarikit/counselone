import { useMemo } from 'react'
import { Minus, Plus } from 'lucide-react'
import { MarketingSection, SectionEyebrow, SectionTitle } from '@/features/marketing/components/marketing-section'
import {
  MARKETING_PRICING_CATALOG,
  MARKETING_PILOT_LAUNCH,
  isMarketingPilotActive,
  type MarketingAddonId,
  type MarketingPackageId,
  type PricingSelection,
  calculateMarketingPrice,
  formatMarketingMoney,
  getPackagePilotFirstMonthMinor,
} from '@/lib/marketing-pricing'
import { MarketingTrialCtaLink } from '@/features/marketing/components/marketing-trial-cta-link'
import { cn } from '@/lib/utils'

export function MarketingPricingSection({
  selection,
  onChange,
  onRequestPlan,
}: {
  selection: PricingSelection
  onChange: (next: PricingSelection) => void
  onRequestPlan?: () => void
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
    <MarketingSection id="pricing" className="bg-warm-ivory pt-6 pb-14 md:pt-8 md:pb-20" innerClassName="space-y-8 sm:space-y-10">
      <div className="mx-auto max-w-4xl text-center">
        <SectionEyebrow>/ Flexible pricing</SectionEyebrow>
        <div className="mt-3">
          <SectionTitle>Build your CounselOne plan and see your price instantly</SectionTitle>
          <span className="mx-auto mt-4 block h-0.5 w-12 bg-muted-gold" aria-hidden />
        </div>
        <p className="mx-auto mt-6 max-w-3xl text-sm leading-relaxed text-slate-teal sm:text-base">
          Customize seats, capabilities, and billing frequency.
          {isMarketingPilotActive()
            ? ` Pilot soft-launch: first month Practice ${formatMarketingMoney(MARKETING_PILOT_LAUNCH.firstMonthMinorByPackage.professional ?? 0, 'PHP')} · Enterprise ${formatMarketingMoney(MARKETING_PILOT_LAUNCH.firstMonthMinorByPackage.enterprise ?? 0, 'PHP')} through ${MARKETING_PILOT_LAUNCH.endsOn}.`
            : ' Contact us for custom quotations.'}
        </p>
      </div>

      <div className="mx-auto grid w-full max-w-[min(100%,44rem)] gap-8 sm:max-w-[min(100%,56rem)] lg:max-w-[min(100%,72rem)] lg:grid-cols-[minmax(0,1.6fr)_minmax(270px,340px)] lg:items-stretch lg:gap-10">
        <div className="space-y-5 rounded-2xl border border-border bg-surface p-5 shadow-(--shadow-card) sm:p-6 lg:p-7">
          <div>
            <p className="mb-3 text-sm font-semibold text-midnight-navy">Choose a package</p>
            <div className="grid gap-3 sm:grid-cols-3">
              {packages.map((pkg) => {
                const selected = selection.packageId === pkg.id
                const listMinor = pkg.monthlyPrice[selection.currency]
                const pilotMinor = getPackagePilotFirstMonthMinor(pkg.id, selection.currency)
                return (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => onChange({ ...selection, packageId: pkg.id as MarketingPackageId })}
                    className={cn(
                      'rounded-xl border p-4 text-left transition-shadow sm:p-[1.125rem]',
                      selected ? 'border-muted-gold ring-2 ring-muted-gold/30' : 'border-border hover:border-slate-teal/40',
                    )}
                  >
                    {'popular' in pkg && pkg.popular ? (
                      <span className="mb-1.5 inline-block rounded-full bg-muted-gold/15 px-2.5 py-0.5 text-xs font-semibold text-muted-gold">
                        Most popular
                      </span>
                    ) : null}
                    <p className="font-display text-base font-semibold text-midnight-navy">{pkg.name}</p>
                    <p className="mt-1.5 text-sm leading-snug text-muted">{pkg.description}</p>
                    <p className="mt-2.5 text-base font-semibold text-slate-teal">
                      {pilotMinor != null ? (
                        <>
                          {formatMarketingMoney(pilotMinor, selection.currency)}
                          <span className="text-xs font-normal text-muted"> first month</span>
                        </>
                      ) : (
                        <>
                          {formatMarketingMoney(listMinor, selection.currency)}
                          <span className="text-xs font-normal text-muted"> / seat / mo</span>
                        </>
                      )}
                    </p>
                    {pilotMinor != null ? (
                      <p className="mt-1 text-xs text-muted">
                        Then {formatMarketingMoney(listMinor, selection.currency)} / seat / mo after pilot (through{' '}
                        {MARKETING_PILOT_LAUNCH.endsOn})
                      </p>
                    ) : null}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 sm:gap-6">
            <div>
              <p className="text-sm font-semibold text-midnight-navy">Seats</p>
              <div className="mt-2 flex items-center gap-2">
                <button type="button" className="rounded-md border border-border p-2.5" onClick={() => setSeats(-1)} aria-label="Decrease seats">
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
                  className="h-11 w-[4.25rem] rounded-md border border-border text-center text-base font-medium"
                />
                <button type="button" className="rounded-md border border-border p-2.5" onClick={() => setSeats(1)} aria-label="Increase seats">
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div>
              <p className="text-sm font-semibold text-midnight-navy">Billing</p>
              <div className="mt-2 flex rounded-lg border border-border p-0.5">
                {(['monthly', 'annual'] as const).map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => onChange({ ...selection, billing: b })}
                    className={cn(
                      'rounded-md px-4 py-2 text-sm font-medium capitalize',
                      selection.billing === b ? 'bg-midnight-navy text-white' : 'text-midnight-navy',
                    )}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-sm font-semibold text-midnight-navy">Currency</p>
              <div className="mt-2 flex rounded-lg border border-border p-0.5" role="group" aria-label="Pricing currency">
                {MARKETING_PRICING_CATALOG.currencies.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onChange({ ...selection, currency: c })}
                    className={cn(
                      'min-w-[3.5rem] rounded-md px-4 py-2 text-sm font-semibold tracking-wide',
                      selection.currency === c ? 'bg-midnight-navy text-white' : 'text-midnight-navy hover:bg-warm-ivory',
                    )}
                    aria-pressed={selection.currency === c}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <p className="mb-3 text-sm font-semibold text-midnight-navy">Optional add-ons</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {addons
                .filter((addon) => !(selection.packageId === 'essential' && addon.id === 'integrations_plus'))
                .map((addon) => {
                const currency = selection.currency
                const addonPrice =
                  addon.billing === 'one_time' && 'oneTimePrice' in addon
                    ? `${formatMarketingMoney(addon.oneTimePrice[currency], currency)} one-time`
                    : addon.billing === 'per_seat' && 'monthlyPrice' in addon
                      ? `${formatMarketingMoney(addon.monthlyPrice[currency], currency)} / seat / mo`
                      : 'monthlyPrice' in addon
                        ? `${formatMarketingMoney(addon.monthlyPrice[currency], currency)} / firm / mo`
                        : ''
                return (
                  <label
                    key={addon.id}
                    className={cn(
                      'flex cursor-pointer gap-3 rounded-lg border p-4 text-base',
                      selection.addonIds.includes(addon.id) ? 'border-slate-teal bg-warm-ivory/50' : 'border-border',
                    )}
                  >
                    <input
                      type="checkbox"
                      className="mt-1 h-4 w-4 shrink-0"
                      checked={selection.addonIds.includes(addon.id)}
                      onChange={() => toggleAddon(addon.id)}
                    />
                    <span className="min-w-0">
                      <span className="font-semibold text-midnight-navy">{addon.name}</span>
                      <span className="mt-0.5 block text-sm leading-snug text-muted">{addon.description}</span>
                      {addonPrice ? (
                        <span className="mt-1.5 block text-sm font-medium text-slate-teal">{addonPrice}</span>
                      ) : null}
                    </span>
                  </label>
                )
              })}
            </div>
          </div>
        </div>

        <aside className="rounded-2xl bg-midnight-navy p-6 text-warm-ivory shadow-(--shadow-elevated) sm:p-7">
          <p className="font-display text-xl font-semibold">
            Estimated Total
            <span className="ml-2 rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-semibold tracking-wide text-warm-ivory/90">
              {selection.currency}
            </span>
          </p>
          <ul className="mt-4 space-y-2.5 border-b border-white/10 pb-4 text-base text-warm-ivory/90">
            {breakdown.lines.map((line) => (
              <li key={line.label} className="flex justify-between gap-2">
                <span>{line.label}</span>
                <span>{formatMarketingMoney(line.amountMinor, selection.currency)}</span>
              </li>
            ))}
          </ul>
          {selection.billing === 'annual' &&
          isMarketingPilotActive() &&
          selection.currency === 'PHP' &&
          (selection.packageId === 'professional' || selection.packageId === 'enterprise') ? (
            <p className="mt-3 text-sm text-warm-ivory/80">
              Pilot ₱999 / ₱1,490 first month applies to <strong>monthly</strong> billing only. Annual uses standard rates.
            </p>
          ) : null}
          {selection.billing === 'annual' && breakdown.annualSavingsMinor > 0 ? (
            <p className="mt-3 rounded-full bg-slate-teal/40 px-3 py-1.5 text-center text-sm">
              Save {formatMarketingMoney(breakdown.annualSavingsMinor, selection.currency)} ({annualDiscountPercent}% annual)
            </p>
          ) : null}
          <p className="mt-4 font-display text-3xl font-semibold text-muted-gold">
            {formatMarketingMoney(breakdown.firstPeriodMinor, selection.currency)}
            <span className="text-base font-normal text-warm-ivory/75">
              {selection.billing === 'annual' ? ' / year' : ' / month'}
            </span>
          </p>
          <p className="mt-2 text-sm text-warm-ivory/75">
            Est. monthly equivalent: {formatMarketingMoney(breakdown.displayMonthlyMinor, selection.currency)}
          </p>
          <MarketingTrialCtaLink
            onClick={onRequestPlan}
            className="mt-6 w-full justify-center rounded-lg bg-muted-gold py-3.5 text-base font-medium text-white hover:bg-[#a68850]"
          />
        </aside>
      </div>
    </MarketingSection>
  )
}