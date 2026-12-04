import { useMemo } from 'react'
import { ArrowRight, Check, Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { RegistrationStepIndicator } from '@/features/registration/components/registration-step-indicator'
import {
  MARKETING_PILOT_LAUNCH,
  MARKETING_PRICING_CATALOG,
  type MarketingAddonId,
  type MarketingPackageId,
  type PricingSelection,
  calculateMarketingPrice,
  formatAddonPrice,
  formatMarketingMoney,
  getMarketingPackage,
  getPackagePilotFirstMonthMinor,
} from '@/lib/marketing-pricing'
import { cn } from '@/lib/utils'

type Props = {
  selection: PricingSelection
  onChange: (next: PricingSelection) => void
  onBack: () => void
  onStartTrial: () => void | Promise<void>
  isSubmitting?: boolean
}

export function RegistrationStepTwo({ selection, onChange, onBack, onStartTrial, isSubmitting }: Props) {
  const breakdown = useMemo(() => calculateMarketingPrice(selection), [selection])
  const { packages, addons, annualDiscountPercent } = MARKETING_PRICING_CATALOG
  const pkg = getMarketingPackage(selection.packageId)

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

  const recurringAfterTrial =
    selection.billing === 'annual'
      ? formatMarketingMoney(breakdown.annualRecurringMinor, selection.currency)
      : formatMarketingMoney(breakdown.monthlyRecurringMinor, selection.currency)

  return (
    <div className="-mt-6 overflow-hidden rounded-2xl border border-slate-teal/20 bg-surface shadow-(--shadow-card) ring-1 ring-midnight-navy/5">
      <div className="flex h-1.5 w-full" aria-hidden>
        <span className="flex-[2] bg-muted-gold" />
        <span className="flex-[3] bg-slate-teal" />
        <span className="flex-[5] bg-midnight-navy" />
      </div>
      <div className="grid w-full min-w-0 gap-0 px-6 py-8 sm:px-8 sm:py-10 lg:grid-cols-[minmax(0,1fr)_minmax(280px,340px)] lg:gap-8">
      <div className="flex flex-col">
        <StepHeader />
        <div className="mt-6 text-center lg:text-left">
          <h1 className="font-display text-2xl font-semibold text-midnight-navy sm:text-[1.65rem]">
            Select your plan
          </h1>
          <p className="mt-2 text-sm text-slate-teal">
            Choose the package you would like to use during your free trial.
          </p>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {packages.map((p) => {
            const selected = selection.packageId === p.id
            const price = p.firstSeatPrice[selection.currency]
            const extraPrice = p.additionalSeatPrice[selection.currency]
            const promoMinor = getPackagePilotFirstMonthMinor(p.id, selection.currency)
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onChange({ ...selection, packageId: p.id as MarketingPackageId })}
                className={cn(
                  'rounded-xl border p-4 text-left transition-shadow',
                  selected ? 'border-muted-gold bg-muted-gold/5 ring-2 ring-muted-gold/25' : 'border-border hover:border-slate-teal/40',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-display text-base font-semibold text-midnight-navy">{p.name}</p>
                  <span
                    className={cn(
                      'mt-0.5 h-4 w-4 shrink-0 rounded-full border-2',
                      selected ? 'border-muted-gold bg-muted-gold' : 'border-border',
                    )}
                    aria-hidden
                  />
                </div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {promoMinor != null ? (
                    <span className="inline-block rounded-full bg-muted-gold px-2 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase">
                      {MARKETING_PILOT_LAUNCH.badge}
                    </span>
                  ) : null}
                  {'popular' in p && p.popular ? (
                    <span className="inline-block text-[10px] font-semibold uppercase tracking-wide text-muted-gold">
                      Most popular
                    </span>
                  ) : null}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-muted">{p.description}</p>
                <p className="mt-3 text-sm font-semibold text-slate-teal">
                  {promoMinor != null ? (
                    <>
                      {formatMarketingMoney(promoMinor, selection.currency)}
                      <span className="text-xs font-normal text-muted"> first month · first seat</span>
                    </>
                  ) : (
                    <>
                      {formatMarketingMoney(price, selection.currency)}
                      <span className="text-xs font-normal text-muted"> / month · first seat</span>
                    </>
                  )}
                </p>
                {promoMinor != null ? (
                  <p className="mt-0.5 text-[11px] text-muted">
                    Promotional launch price, then {formatMarketingMoney(price, selection.currency)} / month
                  </p>
                ) : null}
                <p className="mt-0.5 text-[11px] font-medium text-slate-teal">
                  Each additional seat: {formatMarketingMoney(extraPrice, selection.currency)} / month
                </p>
                <p className="mt-3 text-[11px] font-semibold text-midnight-navy">{p.featuresHeading}</p>
                <ul className="mt-1.5 space-y-1 text-xs text-midnight-navy/85">
                  {p.highlights.map((h) => (
                    <li key={h} className="flex gap-1.5">
                      <Check className="mt-0.5 h-3 w-3 shrink-0 text-muted-gold" />
                      {h}
                    </li>
                  ))}
                </ul>
              </button>
            )
          })}
        </div>

        <PlanControls
          selection={selection}
          onChange={onChange}
          setSeats={setSeats}
          annualDiscountPercent={annualDiscountPercent}
        />

        <div className="mt-8">
          <h2 className="text-sm font-semibold text-midnight-navy">Optional add-ons</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {addons.map((addon) => {
              const checked = selection.addonIds.includes(addon.id)
              const priceLabel = formatAddonPrice(addon, selection.currency)

              return (
                <label
                  key={addon.id}
                  className={cn(
                    'flex cursor-pointer gap-3 rounded-xl border p-4',
                    checked ? 'border-muted-gold bg-muted-gold/5' : 'border-border',
                  )}
                >
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 accent-muted-gold"
                    checked={checked}
                    onChange={() => toggleAddon(addon.id)}
                  />
                  <span>
                    <span className="block text-sm font-medium text-midnight-navy">{addon.name}</span>
                    <span className="mt-1 block text-xs text-muted">{addon.description}</span>
                    <span className="mt-2 block text-xs font-medium text-slate-teal">{priceLabel}</span>
                    {addon.pricing.kind !== 'firm_monthly_range' ? (
                      <span className="mt-1 block text-[10px] text-muted">Billed separately — not charged during trial</span>
                    ) : null}
                  </span>
                </label>
              )
            })}
          </div>
        </div>

        <div className="mt-8 flex flex-col-reverse gap-3 border-t border-border pt-6 xl:hidden">
          <Button type="button" variant="ghost" onClick={onBack}>
            Back
          </Button>
          <Button
            type="button"
            className="bg-muted-gold text-white hover:bg-[#a68850]"
            loading={isSubmitting}
            onClick={() => void onStartTrial()}
          >
            Start 15-day free trial <ArrowRight className="ml-1 h-4 w-4" />
          </Button>
        </div>
      </div>

      <TrialSummaryAside
        selection={selection}
        pkgName={pkg.name}
        breakdown={breakdown}
        recurringAfterTrial={recurringAfterTrial}
        annualDiscountPercent={annualDiscountPercent}
        onBack={onBack}
        onStartTrial={onStartTrial}
        isSubmitting={isSubmitting}
      />
      </div>
    </div>
  )
}

function StepHeader() {
  return (
    <div className="flex flex-col items-center text-center">
      <RegistrationStepIndicator step={2} />
      <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted-gold sm:text-sm">Step 2 of 2</p>
    </div>
  )
}

function PlanControls({
  selection,
  onChange,
  setSeats,
  annualDiscountPercent,
}: {
  selection: PricingSelection
  onChange: (next: PricingSelection) => void
  setSeats: (delta: number) => void
  annualDiscountPercent: number
}) {
  return (
    <div className="mt-8 flex flex-wrap items-end gap-6 border-y border-border py-6">
      <div>
        <p className="text-sm font-semibold text-midnight-navy">
          Seats <span className="text-red-600">*</span>
        </p>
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
              onChange({
                ...selection,
                seats: Math.min(
                  MARKETING_PRICING_CATALOG.maxSeats,
                  Math.max(MARKETING_PRICING_CATALOG.minSeats, Number(e.target.value) || 1),
                ),
              })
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
              className={cn(
                'rounded-md px-4 py-2 text-sm font-medium capitalize',
                selection.billing === b ? 'bg-midnight-navy text-white' : 'text-midnight-navy',
              )}
              onClick={() => onChange({ ...selection, billing: b })}
            >
              {b}
              {b === 'annual' ? ` (−${annualDiscountPercent}%)` : ''}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="text-sm font-semibold text-midnight-navy">Currency</p>
        <div className="mt-2 flex rounded-lg border border-border p-0.5">
          {MARKETING_PRICING_CATALOG.currencies.map((c) => (
            <button
              key={c}
              type="button"
              className={cn(
                'rounded-md px-4 py-2 text-sm font-medium',
                selection.currency === c ? 'bg-midnight-navy text-white' : 'text-midnight-navy',
              )}
              onClick={() => onChange({ ...selection, currency: c })}
            >
              {c}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function TrialSummaryAside({
  selection,
  pkgName,
  breakdown,
  recurringAfterTrial,
  annualDiscountPercent,
  onBack,
  onStartTrial,
  isSubmitting,
}: {
  selection: PricingSelection
  pkgName: string
  breakdown: ReturnType<typeof calculateMarketingPrice>
  recurringAfterTrial: string
  annualDiscountPercent: number
  onBack: () => void
  onStartTrial: () => void | Promise<void>
  isSubmitting?: boolean
}) {
  const zero = formatMarketingMoney(0, selection.currency)
  const selectedAddons = breakdown.lines.filter(
    (l) => !l.label.startsWith(pkgName) && !l.label.startsWith('Additional seats'),
  )

  return (
    <aside className="mt-8 flex flex-col rounded-2xl bg-midnight-navy px-6 py-8 text-warm-ivory sm:px-7 lg:mt-0 lg:py-10">
      <h2 className="font-display text-xl font-semibold">Trial summary</h2>
      <TrialChargeNotice />
      <dl className="mt-6 space-y-2 text-sm">
        <SummaryRow label="Plan" value={pkgName} />
        <SummaryRow label="Seats" value={String(selection.seats)} />
        <SummaryRow label="Billing" value={selection.billing === 'annual' ? 'Annual' : 'Monthly'} />
        <SummaryRow label="Currency" value={selection.currency} />
      </dl>
      {selectedAddons.length > 0 ? (
        <ul className="mt-4 space-y-1.5 border-t border-white/10 pt-4 text-xs text-warm-ivory/90">
          {selectedAddons.map((line) => (
            <li key={line.label} className="flex justify-between gap-2">
              <span>{line.label}</span>
              <span>{line.display ?? formatMarketingMoney(line.amountMinor, selection.currency)}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {selection.billing === 'annual' && breakdown.annualSavingsMinor > 0 ? (
        <p className="mt-3 rounded-md bg-white/10 px-3 py-2 text-center text-xs">
          Annual discount: {formatMarketingMoney(breakdown.annualSavingsMinor, selection.currency)} ({annualDiscountPercent}%)
        </p>
      ) : null}
      <div className="mt-6 space-y-3 border-t border-white/10 pt-5 text-sm">
        <p className="flex justify-between font-medium">
          <span>Amount due today</span>
          <span className="text-muted-gold">{zero}</span>
        </p>
        <p className="flex justify-between">
          <span>Est. recurring after trial</span>
          <span>
            {recurringAfterTrial}
            {selection.billing === 'annual' ? ' / year' : ' / mo'}
          </span>
        </p>
        {breakdown.oneTimeMinor > 0 ? (
          <p className="flex justify-between text-warm-ivory/80">
            <span>Future one-time charges</span>
            <span>{formatMarketingMoney(breakdown.oneTimeMinor, selection.currency)}</span>
          </p>
        ) : null}
      </div>
      <p className="mt-4 text-xs leading-relaxed text-warm-ivory/75">
        You will not be charged today. Your workspace trial begins after your email is verified.
      </p>
      <div className="mt-auto hidden flex-col gap-3 pt-8 xl:flex">
        <Button
          type="button"
          className="w-full bg-muted-gold text-white hover:bg-[#a68850]"
          loading={isSubmitting}
          onClick={() => void onStartTrial()}
        >
          Start 15-day free trial <ArrowRight className="ml-1 h-4 w-4" />
        </Button>
        <Button type="button" variant="ghost" className="w-full border-white/30 bg-transparent text-warm-ivory hover:bg-white/10" onClick={onBack}>
          Back
        </Button>
      </div>
    </aside>
  )
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-warm-ivory/75">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  )
}

function TrialChargeNotice() {
  return (
    <p className="mt-4 rounded-lg border border-muted-gold/40 bg-muted-gold/15 px-4 py-3 text-sm leading-relaxed text-warm-ivory">
      <span className="font-semibold text-muted-gold">You won&apos;t be charged today.</span>
      <br />
      Your 15-day free trial starts first.
    </p>
  )
}