import { normalizeCurrencyCode } from '@/lib/currencies'
import { fetchFxRateOnDate } from '@/lib/fx-rates'
import { supabase } from '@/lib/supabase'

export type BillingFxLock = {
  quoteCurrency: string
  rate: number
  lockedOn: string
}

export async function resolveBillingFxLock(params: {
  invoiceCurrency: string
  quoteCurrency: string
  lockedOn: string
  manualUsdToPhp?: number | null
}): Promise<BillingFxLock | null> {
  const from = normalizeCurrencyCode(params.invoiceCurrency)
  const quote = normalizeCurrencyCode(params.quoteCurrency)
  if (from === quote) return null

  const lockedOn = params.lockedOn.slice(0, 10)
  const live = await fetchFxRateOnDate(from, quote, lockedOn)
  if (live) {
    return { quoteCurrency: quote, rate: live.rate, lockedOn: live.asOf || lockedOn }
  }

  const manual = params.manualUsdToPhp
  if (from === 'USD' && quote === 'PHP' && manual != null && manual > 0) {
    return { quoteCurrency: quote, rate: manual, lockedOn }
  }

  return null
}

export async function resolveBillingFxLockForInvoice(
  firmId: string,
  invoiceId: string,
  lockedOn?: string,
): Promise<BillingFxLock | null> {
  const day = lockedOn ?? new Date().toISOString().slice(0, 10)

  const [{ data: inv, error: invErr }, { data: firm, error: firmErr }] = await Promise.all([
    supabase.from('invoices').select('currency, billing_fx_rate').eq('id', invoiceId).eq('firm_id', firmId).single(),
    supabase
      .from('firms')
      .select('default_currency, usd_to_php_display_rate')
      .eq('id', firmId)
      .single(),
  ])
  if (invErr) throw invErr
  if (firmErr) throw firmErr
  if (inv.billing_fx_rate != null) return null

  return resolveBillingFxLock({
    invoiceCurrency: inv.currency,
    quoteCurrency: firm.default_currency,
    lockedOn: day,
    manualUsdToPhp: firm.usd_to_php_display_rate,
  })
}