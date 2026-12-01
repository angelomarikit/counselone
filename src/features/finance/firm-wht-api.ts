import { supabase } from '@/lib/supabase'

export type FirmWhtEntry = {
  id: string
  client: string
  certificate_number: string
  atc_code: string
  income_payment: number
  tax_withheld: number
  period_start: string | null
  period_end: string | null
  notes: string
}

export async function fetchFirmWithholdingTaxRegister(firmId: string) {
  const { data, error } = await supabase.rpc('get_firm_withholding_tax_register', { p_firm_id: firmId })
  if (error) throw error
  return data as {
    rows: FirmWhtEntry[]
    total_income_payment: number
    total_tax_withheld: number
  }
}

export async function saveFirmWithholdingTaxEntry(
  firmId: string,
  payload: {
    id?: string
    client_contact_id?: string | null
    payment_id?: string | null
    certificate_number?: string
    atc_code?: string
    income_payment: number
    tax_withheld: number
    period_start?: string | null
    period_end?: string | null
    notes?: string
  },
) {
  const { data, error } = await supabase.rpc('upsert_firm_withholding_tax_entry', {
    p_firm_id: firmId,
    p_id: payload.id ?? undefined,
    p_client_contact_id: payload.client_contact_id ?? undefined,
    p_payment_id: payload.payment_id ?? undefined,
    p_certificate_number: payload.certificate_number ?? undefined,
    p_atc_code: payload.atc_code ?? 'WI010',
    p_income_payment: payload.income_payment,
    p_tax_withheld: payload.tax_withheld,
    p_period_start: payload.period_start ?? undefined,
    p_period_end: payload.period_end ?? undefined,
    p_notes: payload.notes ?? undefined,
  })
  if (error) throw error
  return data as string
}