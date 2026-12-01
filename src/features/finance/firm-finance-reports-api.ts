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

export async function fetchFirmRevenueByMatter(firmId: string, currency?: string) {
  const { data, error } = await supabase.rpc('get_firm_revenue_by_matter', {
    p_firm_id: firmId,
    p_currency: currency ?? undefined,
  })
  if (error) throw error
  return data as { currency: string; rows: { matter: string; revenue: number }[] }
}

export async function fetchFirmRevenueByLawyer(firmId: string, currency?: string) {
  const { data, error } = await supabase.rpc('get_firm_revenue_by_lawyer', {
    p_firm_id: firmId,
    p_currency: currency ?? undefined,
  })
  if (error) throw error
  return data as { currency: string; rows: { lawyer: string; revenue: number }[] }
}

export async function fetchFirmRetainerBalanceReport(firmId: string, currency?: string) {
  const { data, error } = await supabase.rpc('get_firm_retainer_balance_report', {
    p_firm_id: firmId,
    p_currency: currency ?? undefined,
  })
  if (error) throw error
  return data as {
    currency: string
    rows: { title: string; matter: string; status: string; fee_amount: number | null; hours_remaining: number; hours_used: number }[]
  }
}

export async function fetchFirmTrustFundReport(firmId: string, currency?: string) {
  const { data, error } = await supabase.rpc('get_firm_trust_fund_report', {
    p_firm_id: firmId,
    p_currency: currency ?? undefined,
  })
  if (error) throw error
  return data as {
    currency: string
    total_balance: number
    rows: { account: string; client: string; matter: string; balance: number }[]
  }
}

export async function fetchFirmCashReceiptsJournal(firmId: string, currency?: string) {
  const { data, error } = await supabase.rpc('get_firm_cash_receipts_journal', {
    p_firm_id: firmId,
    p_currency: currency ?? undefined,
  })
  if (error) throw error
  return data as {
    currency: string
    rows: { date: string; reference: string; method: string; client: string; invoice: string; amount: number }[]
  }
}

export async function fetchFirmCashDisbursementsJournal(firmId: string, currency?: string) {
  const { data, error } = await supabase.rpc('get_firm_cash_disbursements_journal', {
    p_firm_id: firmId,
    p_currency: currency ?? undefined,
  })
  if (error) throw error
  return data as {
    currency: string
    rows: { date: string; kind: string; description: string; reference: string; amount: number }[]
  }
}

export async function fetchFirmFinancialAuditTrail(firmId: string, limit = 200) {
  const { data, error } = await supabase.rpc('get_firm_financial_audit_trail', {
    p_firm_id: firmId,
    p_limit: limit,
  })
  if (error) throw error
  return data as {
    rows: { at: string; action: string; entity_type: string; entity_id: string | null; actor: string }[]
  }
}

export async function fetchFirmPaymentReconciliationSummary(firmId: string, currency?: string) {
  const { data, error } = await supabase.rpc('get_firm_payment_reconciliation_summary', {
    p_firm_id: firmId,
    p_currency: currency ?? undefined,
  })
  if (error) throw error
  return data as {
    currency: string
    payment_count: number
    total_received: number
    total_allocated: number
    unallocated: number
    payments_with_variance: number
  }
}

export async function fetchFirmUnbilledByMatter(firmId: string) {
  const { data, error } = await supabase.rpc('get_firm_unbilled_by_matter', { p_firm_id: firmId })
  if (error) throw error
  return data as {
    rows: {
      matter_id: string
      matter: string
      time_count: number
      time_amount: number
      expense_count: number
      expense_amount: number
    }[]
  }
}