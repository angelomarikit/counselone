import { normalizeCurrencyCode } from '@/lib/currencies'

export type FxQuote = {
  rate: number
  asOf: string
}

/** ECB-backed daily rates (Frankfurter). Display-only; not for ledger posting. */
export async function fetchFxRate(from: string, to: string): Promise<FxQuote | null> {
  const base = normalizeCurrencyCode(from)
  const quote = normalizeCurrencyCode(to)
  if (base === quote) return null

  try {
    const url = `https://api.frankfurter.app/latest?from=${encodeURIComponent(base)}&to=${encodeURIComponent(quote)}`
    const res = await fetch(url)
    if (!res.ok) return null
    const json = (await res.json()) as { date?: string; rates?: Record<string, number> }
    const rate = json.rates?.[quote]
    if (typeof rate !== 'number' || rate <= 0) return null
    return { rate, asOf: json.date ?? '' }
  } catch {
    return null
  }
}