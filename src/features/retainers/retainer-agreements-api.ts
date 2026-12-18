import { enrichMatterRowsWithClientCompany } from '@/features/matters/matter-options'
import { supabase } from '@/lib/supabase'

export type RetainerAgreementListRow = {
  id: string
  matter_id: string
  title: string
  currency: string
  fee_amount: number | null
  overage_hourly_rate: number | null
  included_hours: number
  hours_used: number
  rollover_hours: number
  opening_rollover_hours: number
  rollover_months: number
  start_date: string
  end_date: string | null
  status: string
  matters?: { reference_number: string; title: string; clientCompanyName: string } | null
}

export type RetainerBalanceRow = {
  retainer_id: string
  period_month: string
  included_hours: number
  rollover_in_hours: number
  hours_used: number
  remaining_hours: number
  overage_hours: number
  rollover_out_hours: number
  expiring_hours: number
  expiring_next_month_hours: number
}

export async function fetchRetainerAgreements(firmId: string): Promise<RetainerAgreementListRow[]> {
  const { data, error } = await supabase
    .from('retainer_agreements')
    .select(
      'id, matter_id, title, currency, fee_amount, overage_hourly_rate, included_hours, hours_used, rollover_hours, opening_rollover_hours, rollover_months, start_date, end_date, status',
    )
    .eq('firm_id', firmId)
    .order('start_date', { ascending: false })
    .limit(100)
  if (error) throw error
  const raw = data ?? []
  const ids = [...new Set(raw.map((r) => r.matter_id))]
  const map = new Map<string, { reference_number: string; title: string; clientCompanyName: string }>()
  if (ids.length) {
    const { data: matters } = await supabase
      .from('matters')
      .select('id, reference_number, title, client_contact_id')
      .in('id', ids)
    const enriched = await enrichMatterRowsWithClientCompany(firmId, (matters ?? []) as {
      id: string
      reference_number: string
      title: string
      client_contact_id: string | null
    }[])
    for (const m of enriched) {
      map.set(m.id, {
        reference_number: m.reference_number,
        title: m.title,
        clientCompanyName: m.clientCompanyName,
      })
    }
  }
  return raw.map((r) => ({ ...r, matters: map.get(r.matter_id) ?? null })) as RetainerAgreementListRow[]
}

export async function fetchRetainerCurrentBalances(firmId: string): Promise<RetainerBalanceRow[]> {
  const { data, error } = await supabase.rpc('get_retainer_current_balances', { p_firm_id: firmId })
  if (error) throw error
  return (data ?? []) as RetainerBalanceRow[]
}