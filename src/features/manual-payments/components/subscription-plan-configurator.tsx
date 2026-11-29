import { useMemo } from 'react'
import { Minus, Plus } from 'lucide-react'
import {
  MARKETING_PRICING_CATALOG,
  type MarketingAddonId,
  type MarketingPackageId,
  type PricingSelection,
  calculateMarketingPrice,
  formatMarketingMoney,
} from '@/lib/marketing-pricing'
import { cn } from '@/lib/utils'

export function SubscriptionPlanConfigurator({
  selection,
  onChange,
}: {
  selection: PricingSelection
  onChange: (next: PricingSelection) => void
}) {
  const breakdown = useMemo(() => calculateMarketingPrice(selection), [selection])
  const { packages, addons, annualDiscountPercent } = MARKETING_PRICING_CATALOG
  const currency = selection.currency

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
    <div className="space-y-5">
      <div>
        <p className="mb-2 text-sm font-semibold text-midnight-navy">Choose a package</p>
        <div className="grid gap-2 sm:grid-cols-3">
          {packages.map((pkg) => {
            const selected = selection.packageId === pkg.id
            const price = pkg.monthlyPrice[currency]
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
                    Popular
                  </span>
                ) : null}
                <p className="font-semibold text-midnight-navy">{pkg.name}</p>
                <p className="mt-1 text-xs leading-snug text-muted">{pkg.description}</p>
                <p className="mt-2 text-sm font-semibold text-slate-teal">
                  {formatMarketingMoney(price, currency)}
                  <span className="text-xs font-normal text-muted"> / seat / mo</span>
                </p>
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-6">
        <div>
          <p className="text-sm font-semibold text-midnight-navy">Seats</p>
          <div className="mt-2 flex items-center gap-2">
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
              className="h-10 w-16 rounded-md border border-border text-center text-sm font-medium"
            />
            <button type="button" className="rounded-md border border-border p-2" onClick={() => setSeats(1)} aria-label="Increase seats">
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
          {selection.billing === 'annual' ? (
            <p className="mt-1 text-xs text-muted">Save {annualDiscountPercent}% vs paying monthly for 12 months</p>
          ) : null}
        </div>
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold text-midnight-navy">Optional add-ons</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {addons.map((addon) => {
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
                  'flex cursor-pointer gap-2 rounded-lg border p-3',
                  selection.addonIds.includes(addon.id) ? 'border-slate-teal bg-warm-ivory/50' : 'border-border',
                )}
              >
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 shrink-0"
                  checked={selection.addonIds.includes(addon.id)}
                  onChange={() => toggleAddon(addon.id)}
                />
                <span className="min-w-0 text-sm">
                  <span className="font-semibold text-midnight-navy">{addon.name}</span>
                  <span className="mt-0.5 block text-xs text-muted">{addon.description}</span>
                  {addonPrice ? <span className="mt-1 block text-xs font-medium text-slate-teal">{addonPrice}</span> : null}
                </span>
              </label>
            )
          })}
        </div>
      </div>

      <div className="rounded-xl bg-midnight-navy p-4 text-warm-ivory">
        <p className="text-sm font-semibold">Amount due this payment</p>
        <ul className="mt-2 space-y-1 border-b border-white/10 pb-2 text-xs text-warm-ivory/90">
          {breakdown.lines.map((line) => (
            <li key={line.label} className="flex justify-between gap-2">
              <span>{line.label}</span>
              <span>{formatMarketingMoney(line.amountMinor, currency)}</span>
            </li>
          ))}
        </ul>
        {selection.billing === 'annual' && breakdown.annualSavingsMinor > 0 ? (
          <p className="mt-2 text-xs text-warm-ivory/80">
            Annual savings: {formatMarketingMoney(breakdown.annualSavingsMinor, currency)}
          </p>
        ) : null}
        <p className="mt-2 text-2xl font-semibold tabular-nums text-muted-gold">
          {formatMarketingMoney(breakdown.firstPeriodMinor, currency)}
          <span className="text-sm font-normal text-warm-ivory/75">
            {selection.billing === 'annual' ? ' / year' : ' / month'}
          </span>
        </p>
      </div>
    </div>
  )
}