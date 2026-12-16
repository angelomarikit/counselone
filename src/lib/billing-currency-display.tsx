import { normalizeCurrencyCode } from '@/lib/currencies'
import type { BillingFxLock } from '@/features/billing/billing-fx-lock'
import { formatMoney, roundMoney } from '@/lib/money'

export function BillingAmountDual({
  amount,
  currency,
  locked,
  previewLabel,
  className,
  secondaryClassName,
}: {
  amount: number
  currency: string
  /** Locked at billing issue — never changes after issue. */
  locked?: BillingFxLock | null
  /** Shown on drafts only (e.g. "preview"). */
  previewLabel?: string
  className?: string
  secondaryClassName?: string
}) {
  const code = normalizeCurrencyCode(currency)
  const primary = formatMoney(amount, code)

  if (!locked || locked.rate <= 0) {
    return <span className={className}>{primary}</span>
  }

  const quote = normalizeCurrencyCode(locked.quoteCurrency)
  if (code === quote) {
    return <span className={className}>{primary}</span>
  }

  const converted = roundMoney(amount * locked.rate, quote)
  const suffix = previewLabel ? ` · ${previewLabel}` : ''
  return (
    <span className={className}>
      {primary}
      <span className={secondaryClassName ?? 'text-muted'}>
        {' '}
        / {formatMoney(converted, quote)}
        {suffix}
      </span>
    </span>
  )
}

export function billingFxLockFromInvoice(inv: {
  currency: string
  billing_fx_quote_currency?: string | null
  billing_fx_rate?: number | null
  billing_fx_locked_on?: string | null
}): BillingFxLock | null {
  const rate = inv.billing_fx_rate
  const quote = inv.billing_fx_quote_currency
  if (rate == null || rate <= 0 || !quote?.trim()) return null
  if (normalizeCurrencyCode(inv.currency) === normalizeCurrencyCode(quote)) return null
  return {
    quoteCurrency: normalizeCurrencyCode(quote),
    rate: Number(rate),
    lockedOn: inv.billing_fx_locked_on ?? '',
  }
}