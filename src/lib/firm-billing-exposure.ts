import { fetchMatterClientBillingDefaults, fetchMatterOptions } from '@/features/matters/matter-options'
import { normalizeCurrencyCode } from '@/lib/currencies'
import { sumInCurrency } from '@/lib/currency-aggregate'
import { supabase } from '@/lib/supabase'

export type UnbilledTimeEntryRow = {
  matter_id: string
  duration_minutes: number
  rate_per_hour: number | null
  amount: number | null
  currency: string | null
}

/** Same valuation order as draft billing: client standard rate → entry rate → implied rate from stored amount. */
export function valueUnbilledTimeAtBillingRate(
  entry: UnbilledTimeEntryRow,
  matterClientRate: number | null | undefined,
): number {
  const hours = Number(entry.duration_minutes) / 60
  if (!Number.isFinite(hours) || hours <= 0) return 0

  let rate = 0
  if (matterClientRate != null && matterClientRate > 0) {
    rate = matterClientRate
  } else if (entry.rate_per_hour != null && Number(entry.rate_per_hour) > 0) {
    rate = Number(entry.rate_per_hour)
  } else if (entry.amount != null && Number(entry.amount) > 0) {
    rate = Number(entry.amount) / hours
  }

  if (!Number.isFinite(rate) || rate <= 0) return 0
  return Math.round(hours * rate * 100) / 100
}

export async function fetchMatterClientStandardRates(
  firmId: string,
  matterIds: string[],
): Promise<Map<string, number | null>> {
  const map = new Map<string, number | null>()
  if (!matterIds.length) return map

  const options = await fetchMatterOptions(firmId, 500)
  for (const m of options) {
    map.set(m.id, m.client_default_hourly_rate ?? null)
  }

  const needsRate = [...new Set(matterIds)].filter((id) => {
    const r = map.get(id)
    return r == null || r <= 0
  })

  await Promise.all(
    needsRate.map(async (matterId) => {
      try {
        const defaults = await fetchMatterClientBillingDefaults(firmId, matterId)
        if (defaults.defaultHourlyRate != null && defaults.defaultHourlyRate > 0) {
          map.set(matterId, defaults.defaultHourlyRate)
        } else if (!map.has(matterId)) {
          map.set(matterId, null)
        }
      } catch {
        if (!map.has(matterId)) map.set(matterId, null)
      }
    }),
  )

  return map
}

export function sumUnbilledTimeAtClientRates(
  entries: UnbilledTimeEntryRow[],
  matterRates: Map<string, number | null>,
  targetCurrency: string,
): number {
  return sumInCurrency(
    entries,
    targetCurrency,
    (e) => valueUnbilledTimeAtBillingRate(e, matterRates.get(e.matter_id)),
    (e) => normalizeCurrencyCode(e.currency ?? targetCurrency),
  )
}

export type FirmBillingExposure = {
  currency: string
  issuedOpen: number
  draftBilling: number
  unbilledTime: number
  unbilledExpenses: number
  unbilledTotal: number
  /** Issued open + draft statements + unbilled (client rate for time + approved expenses). */
  totalOutstanding: number
}

const OPEN_INVOICE_STATUSES = ['issued', 'partially_paid', 'pending_payment', 'pending'] as const

/** Firm-wide outstanding aligned with draft billing (client standard hourly rate for unbilled time). */
export async function fetchFirmBillingExposure(
  firmId: string,
  currency: string,
): Promise<FirmBillingExposure> {
  const cur = normalizeCurrencyCode(currency)

  const { data: invRows, error: invErr } = await supabase
    .from('invoices')
    .select('total, amount_paid, currency, status')
    .eq('firm_id', firmId)
    .neq('status', 'void')
  if (invErr) throw invErr

  const rows = invRows ?? []
  const issuedOpen = sumInCurrency(
    rows.filter((r) => OPEN_INVOICE_STATUSES.includes(r.status as (typeof OPEN_INVOICE_STATUSES)[number])),
    cur,
    (r) => Math.max(Number(r.total) - Number(r.amount_paid), 0),
    (r) => r.currency,
  )
  const draftBilling = sumInCurrency(
    rows.filter((r) => r.status === 'draft'),
    cur,
    (r) => Number(r.total),
    (r) => r.currency,
  )

  const { data: teRows, error: teErr } = await supabase
    .from('time_entries')
    .select('matter_id, duration_minutes, rate_per_hour, amount, currency')
    .eq('firm_id', firmId)
    .eq('billable', true)
    .is('invoice_line_id', null)
  if (teErr) throw teErr

  const timeEntries = (teRows ?? []) as UnbilledTimeEntryRow[]
  const matterIds = [...new Set(timeEntries.map((t) => t.matter_id))]
  const matterRates = await fetchMatterClientStandardRates(firmId, matterIds)
  const unbilledTime = sumUnbilledTimeAtClientRates(timeEntries, matterRates, cur)

  const { data: exRows, error: exErr } = await supabase
    .from('expenses')
    .select('amount, currency')
    .eq('firm_id', firmId)
    .eq('billable', true)
    .eq('status', 'approved')
    .is('invoice_line_id', null)
  if (exErr) throw exErr

  const unbilledExpenses = sumInCurrency(exRows ?? [], cur, (r) => Number(r.amount), (r) => r.currency)
  const unbilledTotal = unbilledTime + unbilledExpenses

  return {
    currency: cur,
    issuedOpen,
    draftBilling,
    unbilledTime,
    unbilledExpenses,
    unbilledTotal,
    totalOutstanding: issuedOpen + draftBilling + unbilledTotal,
  }
}