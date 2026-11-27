import { normalizeCurrencyCode } from '@/lib/currencies'

const PHP_LOCALE = 'en-PH'

/** Minor units for display (no crypto); JPY typically 0 — we use 2 for consistency in legal billing UI. */
export function currencyMinorUnits(code: string): number {
  const c = normalizeCurrencyCode(code)
  if (c === 'JPY' || c === 'KRW') return 0
  return 2
}

export function roundMoney(amount: number, currency: string): number {
  const decimals = currencyMinorUnits(currency)
  const factor = 10 ** decimals
  return Math.round(amount * factor) / factor
}

export function formatMoney(amount: number, currency = 'PHP') {
  const code = normalizeCurrencyCode(currency)
  const decimals = currencyMinorUnits(code)
  if (code === 'PHP') {
    try {
      const formatted = new Intl.NumberFormat(PHP_LOCALE, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }).format(amount)
      return `₱${formatted}`
    } catch {
      return `₱${amount.toFixed(decimals)}`
    }
  }
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: code,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(amount)
  } catch {
    return `${code} ${amount.toFixed(decimals)}`
  }
}

/** @deprecated Use normalizeCurrencyCode from @/lib/currencies */
export function firmCurrency(code?: string | null) {
  return normalizeCurrencyCode(code)
}