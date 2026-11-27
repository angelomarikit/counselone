import { normalizeCurrencyCode } from '@/lib/currencies'

export function uniqueCurrencyCodes<T>(rows: T[], getCurrency: (row: T) => string | null | undefined): string[] {
  const set = new Set<string>()
  for (const row of rows) {
    set.add(normalizeCurrencyCode(getCurrency(row)))
  }
  return [...set].sort()
}

export function sumInCurrency<T>(
  rows: T[],
  currency: string,
  getAmount: (row: T) => number,
  getCurrency: (row: T) => string | null | undefined,
): number {
  const target = normalizeCurrencyCode(currency)
  return rows
    .filter((row) => normalizeCurrencyCode(getCurrency(row)) === target)
    .reduce((sum, row) => sum + getAmount(row), 0)
}

export function hasMixedCurrencies<T>(rows: T[], getCurrency: (row: T) => string | null | undefined): boolean {
  return uniqueCurrencyCodes(rows, getCurrency).length > 1
}