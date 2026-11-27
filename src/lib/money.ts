const PHP_LOCALE = 'en-PH'

export function formatMoney(amount: number, currency = 'PHP') {
  const code = firmCurrency(currency)
  if (code === 'PHP') {
    try {
      const formatted = new Intl.NumberFormat(PHP_LOCALE, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(amount)
      return `₱${formatted}`
    } catch {
      return `₱${amount.toFixed(2)}`
    }
  }
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: code }).format(amount)
  } catch {
    return `${code} ${amount.toFixed(2)}`
  }
}

/** Firm-facing currency: defaults to PHP; treats legacy `USD` rows as PHP until DB backfill runs. */
export function firmCurrency(code?: string | null) {
  const normalized = (code?.trim().toUpperCase() || 'PHP').slice(0, 3)
  if (normalized === 'USD') return 'PHP'
  return normalized
}