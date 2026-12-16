import { normalizeCurrencyCode } from '@/lib/currencies'
import type { FxQuote } from '@/lib/fx-rates'
import { formatMoney, roundMoney } from '@/lib/money'

export type BillingDualCurrencyOptions = {
  /** Currency shown after “/” (usually firm default or active billing filter). */
  displayCurrency: string
  rates: Partial<Record<string, FxQuote>>
}

function resolveDisplayRate(from: string, to: string, rates: Partial<Record<string, FxQuote>>): FxQuote | null {
  const base = normalizeCurrencyCode(from)
  const quote = normalizeCurrencyCode(to)
  if (base === quote) return null
  const entry = rates[base]
  if (entry && entry.rate > 0) return entry
  return null
}

export function BillingAmountDual({
  amount,
  currency,
  options,
  className,
  secondaryClassName,
}: {
  amount: number
  currency: string
  options: BillingDualCurrencyOptions
  className?: string
  secondaryClassName?: string
}) {
  const code = normalizeCurrencyCode(currency)
  const primary = formatMoney(amount, code)
  const quote = resolveDisplayRate(code, options.displayCurrency, options.rates)

  if (!quote) {
    return <span className={className}>{primary}</span>
  }

  const converted = roundMoney(amount * quote.rate, options.displayCurrency)
  return (
    <span className={className}>
      {primary}
      <span className={secondaryClassName ?? 'text-muted'}>
        {' '}
        / {formatMoney(converted, options.displayCurrency)}
      </span>
    </span>
  )
}