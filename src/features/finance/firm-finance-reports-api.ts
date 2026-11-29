import { supabase } from '@/lib/supabase'

export async function fetchFirmRevenueByClient(firmId: string, currency?: string) {
  const { data, error } = await supabase.rpc('get_firm_revenue_by_client', {
    p_firm_id: firmId,
    p_currency: currency ?? undefined,
  })
  if (error) throw error
  return data as { currency: string; rows: { client: string; revenue: number }[] }
}

export async function fetchFirmCollectionsReport(firmId: string, currency?: string) {
  const { data, error } = await supabase.rpc('get_firm_collections_report', {
    p_firm_id: firmId,
    p_currency: currency ?? undefined,
  })
  if (error) throw error
  return data as { currency: string; rows: { month: string; method: string; amount: number }[] }
}

export async function fetchFirmExpenseReportSummary(firmId: string, currency?: string) {
  const { data, error } = await supabase.rpc('get_firm_expense_report_summary', {
    p_firm_id: firmId,
    p_currency: currency ?? undefined,
  })
  if (error) throw error
  return data as { currency: string; total: number; by_category: { category: string; amount: number }[] }
}

export async function fetchFirmStatementOfAccount(firmId: string, currency?: string) {
  const { data, error } = await supabase.rpc('get_firm_statement_of_account', {
    p_firm_id: firmId,
    p_currency: currency ?? undefined,
  })
  if (error) throw error
  return data as {
    currency: string
    as_of: string
    clients: {
      client: string
      total_balance: number
      invoices: { invoice_number: string; due_date: string; total: number; balance: number }[]
    }[]
  }
}

export async function fetchFirmInvoiceNumberingStatus(firmId: string) {
  const { data, error } = await supabase.rpc('get_firm_invoice_numbering_status', { p_firm_id: firmId })
  if (error) throw error
  return data as {
    prefix: string
    next_number: number
    issued_count: number
    void_count: number
    last_issued_number: string | null
  }
}