/** ISO 4217 codes supported in CounselOne financial UI (searchable full list). */
export const PRIORITY_CURRENCY_CODES = ['USD', 'PHP'] as const

export const ISO_4217_CURRENCY_CODES = [
  'AED',
  'AUD',
  'BHD',
  'BND',
  'CAD',
  'CHF',
  'CNY',
  'EUR',
  'GBP',
  'HKD',
  'IDR',
  'INR',
  'JPY',
  'KRW',
  'MYR',
  'NZD',
  'PHP',
  'QAR',
  'SAR',
  'SGD',
  'THB',
  'TWD',
  'USD',
  'VND',
  'ZAR',
] as const

export type Iso4217Code = (typeof ISO_4217_CURRENCY_CODES)[number]

const CODE_SET = new Set<string>(ISO_4217_CURRENCY_CODES)

export function isIso4217Currency(code: string): boolean {
  return CODE_SET.has(code.toUpperCase())
}

export function normalizeCurrencyCode(code?: string | null, fallback = 'PHP'): string {
  const normalized = (code?.trim().toUpperCase() || fallback).slice(0, 3)
  return isIso4217Currency(normalized) ? normalized : fallback
}

/** USD and PHP first, then remaining codes alphabetically. */
export function sortedCurrencyOptions(): string[] {
  const rest = ISO_4217_CURRENCY_CODES.filter(
    (c) => !PRIORITY_CURRENCY_CODES.includes(c as (typeof PRIORITY_CURRENCY_CODES)[number]),
  ).sort()
  return [...PRIORITY_CURRENCY_CODES, ...rest]
}

export function filterCurrencyOptions(query: string): string[] {
  const q = query.trim().toUpperCase()
  const all = sortedCurrencyOptions()
  if (!q) return all
  return all.filter((c) => c.includes(q))
}

export const CURRENCY_LABELS: Record<string, string> = {
  USD: 'US Dollar',
  PHP: 'Philippine Peso',
  EUR: 'Euro',
  GBP: 'British Pound',
  SGD: 'Singapore Dollar',
  AUD: 'Australian Dollar',
  JPY: 'Japanese Yen',
  HKD: 'Hong Kong Dollar',
  CAD: 'Canadian Dollar',
  CHF: 'Swiss Franc',
}

export function currencyOptionLabel(code: string): string {
  const name = CURRENCY_LABELS[code]
  return name ? `${code} — ${name}` : code
}