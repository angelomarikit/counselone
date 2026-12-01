import { supabase } from '@/lib/supabase'

export async function fetchFirmBirComplianceCalendar(firmId: string) {
  const { data, error } = await supabase.rpc('get_firm_bir_compliance_calendar', { p_firm_id: firmId })
  if (error) throw error
  return data as { rows: { date: string; obligation: string; status: string }[] }
}

export async function fetchFirmBirComplianceReadiness(firmId: string) {
  const { data, error } = await supabase.rpc('get_firm_bir_compliance_readiness', { p_firm_id: firmId })
  if (error) throw error
  return data as { rows: { area: string; status: string }[] }
}

export async function fetchFirmBirFormWorkingPapers(firmId: string, currency?: string) {
  const { data, error } = await supabase.rpc('get_firm_bir_form_working_papers', {
    p_firm_id: firmId,
    p_currency: currency ?? undefined,
  })
  if (error) throw error
  return data as {
    currency: string
    forms: {
      form: string
      applicable: boolean
      lines: { label: string; value: string }[]
    }[]
  }
}