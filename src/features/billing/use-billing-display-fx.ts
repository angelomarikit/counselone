import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { normalizeCurrencyCode } from '@/lib/currencies'
import { fetchFxRate, type FxQuote } from '@/lib/fx-rates'

const STALE_MS = 6 * 60 * 60 * 1000

export function useBillingDisplayFx(params: {
  invoiceCurrencies: string[]
  displayCurrency: string
  manualUsdToPhp?: number | null
}) {
  const display = normalizeCurrencyCode(params.displayCurrency)
  const sources = useMemo(() => {
    const set = new Set<string>()
    for (const c of params.invoiceCurrencies) {
      const code = normalizeCurrencyCode(c)
      if (code !== display) set.add(code)
    }
    return [...set].sort()
  }, [params.invoiceCurrencies, display])

  const query = useQuery({
    queryKey: ['billing-display-fx', sources.join(','), display],
    enabled: sources.length > 0,
    staleTime: STALE_MS,
    queryFn: async (): Promise<Record<string, FxQuote>> => {
      const out: Record<string, FxQuote> = {}
      await Promise.all(
        sources.map(async (from) => {
          const live = await fetchFxRate(from, display)
          if (live) out[from] = live
        }),
      )
      return out
    },
  })

  const rates = useMemo(() => {
    const map: Record<string, FxQuote> = { ...(query.data ?? {}) }
    const manual = params.manualUsdToPhp
    if (
      display === 'PHP' &&
      manual != null &&
      manual > 0 &&
      sources.includes('USD') &&
      !map.USD
    ) {
      map.USD = { rate: manual, asOf: 'firm-setting' }
    }
    return map
  }, [query.data, params.manualUsdToPhp, display, sources])

  const asOfLabel = useMemo(() => {
    const dates = new Set(
      Object.values(rates)
        .map((r) => r.asOf)
        .filter((d) => d && d !== 'firm-setting'),
    )
    if (dates.size === 1) return [...dates][0] ?? null
    if (dates.size > 1) return 'mixed'
    if (rates.USD?.asOf === 'firm-setting') return null
    return null
  }, [rates])

  return { rates, isLoading: query.isLoading, isError: query.isError, asOfLabel }
}