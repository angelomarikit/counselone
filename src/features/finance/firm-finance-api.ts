import { buildMatterBriefMap } from '@/features/matters/matter-options'
import { formatMatterLabel } from '@/lib/matter-label'
import { z } from 'zod'
import { supabase } from '@/lib/supabase'

export type FirmInvoiceRow = {
  id: string
  matter_id: string
  status: string
  invoice_number: string | null
  billing_statement_number: string | null
  currency: string
  total: number
  amount_paid: number
  due_date: string | null
  issue_date: string | null
  client_name: string | null
  matter_label: string | null
}

const birProfileSchema = z.object({
  firm_id: z.string(),
  registered_name: z.string(),
  trade_name: z.string(),
  tin: z.string(),
  branch_code: z.string(),
  rdo: z.string(),
  vat_status: z.enum(['vat', 'non_vat', 'zero_rated']),
  registered_address: z.string(),
  invoice_series_prefix: z.string(),
  invoice_next_number: z.number(),
  percentage_tax_rate: z.number(),
  compliance_notes: z.string().nullable().optional(),
  is_seeded: z.boolean().optional(),
})

export type FirmBirProfile = z.infer<typeof birProfileSchema>

const taxSummarySchema = z.object({
  currency: z.string(),
  gross_invoiced: z.number(),
  vatable_sales: z.number(),
  vat_exempt_sales: z.number(),
  zero_rated_sales: z.number(),
  output_vat: z.number(),
  eligible_input_vat: z.number(),
  estimated_net_vat: z.number(),
  estimated_percentage_tax: z.number(),
  vat_status: z.string(),
  percentage_tax_rate: z.number(),
})

export type FirmBirTaxSummary = z.infer<typeof taxSummarySchema>

const receivablesSchema = z.object({
  currency: z.string(),
  outstanding: z.number(),
  overdue: z.number(),
  current: z.number(),
  client_balances: z.array(
    z.object({
      id: z.string(),
      client: z.string(),
      matter: z.string(),
      balance: z.number(),
      oldest: z.string(),
    }),
  ),
})

export type FirmReceivablesSummary = z.infer<typeof receivablesSchema>

export async function fetchFirmInvoices(firmId: string): Promise<FirmInvoiceRow[]> {
  const { data, error } = await supabase
    .from('invoices')
    .select(
      'id, matter_id, status, invoice_number, billing_statement_number, currency, total, amount_paid, due_date, issue_date, client_contact_id',
    )
    .eq('firm_id', firmId)
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) throw error
  const rows = data ?? []
  const contactIds = [...new Set(rows.map((r) => r.client_contact_id).filter(Boolean))] as string[]
  const matterIds = [...new Set(rows.map((r) => r.matter_id))]
  const contactMap = new Map<string, string>()
  if (contactIds.length) {
    const { data: contacts } = await supabase.from('contacts').select('id, display_name').in('id', contactIds)
    for (const c of contacts ?? []) contactMap.set(c.id, c.display_name)
  }
  const briefMap = matterIds.length ? await buildMatterBriefMap(firmId, matterIds) : new Map()
  const matterMap = new Map<string, string>()
  for (const [id, brief] of briefMap) matterMap.set(id, formatMatterLabel(brief))
  return rows.map((r) => ({
    id: r.id,
    matter_id: r.matter_id,
    status: r.status,
    invoice_number: r.invoice_number,
    billing_statement_number: r.billing_statement_number,
    currency: r.currency,
    total: Number(r.total),
    amount_paid: Number(r.amount_paid),
    due_date: r.due_date,
    issue_date: r.issue_date,
    client_name: r.client_contact_id ? (contactMap.get(r.client_contact_id) ?? null) : null,
    matter_label: matterMap.get(r.matter_id) ?? null,
  }))
}

export type FirmPaymentRow = {
  id: string
  paid_on: string
  method: string
  reference: string | null
  currency: string
  amount: number
  allocated: number
  unallocated: number
  client_name: string | null
}

export async function fetchFirmPayments(firmId: string): Promise<FirmPaymentRow[]> {
  const { data: payments, error } = await supabase
    .from('payments')
    .select('id, paid_on, method, reference, currency, amount')
    .eq('firm_id', firmId)
    .order('paid_on', { ascending: false })
    .limit(200)
  if (error) throw error
  const ids = (payments ?? []).map((p) => p.id)
  const allocByPayment = new Map<string, number>()
  const clientByPayment = new Map<string, string>()
  if (ids.length) {
    const { data: allocs } = await supabase
      .from('payment_allocations')
      .select('payment_id, amount, invoice_id')
      .eq('firm_id', firmId)
      .in('payment_id', ids)
    const invoiceIds = [...new Set((allocs ?? []).map((a) => a.invoice_id))]
    const invoiceClient = new Map<string, string>()
    if (invoiceIds.length) {
      const { data: invoices } = await supabase
        .from('invoices')
        .select('id, client_contact_id')
        .in('id', invoiceIds)
      const cids = [...new Set((invoices ?? []).map((i) => i.client_contact_id).filter(Boolean))] as string[]
      const cmap = new Map<string, string>()
      if (cids.length) {
        const { data: contacts } = await supabase.from('contacts').select('id, display_name').in('id', cids)
        for (const c of contacts ?? []) cmap.set(c.id, c.display_name)
      }
      for (const i of invoices ?? []) {
        if (i.client_contact_id) invoiceClient.set(i.id, cmap.get(i.client_contact_id) ?? '—')
      }
    }
    for (const a of allocs ?? []) {
      allocByPayment.set(a.payment_id, (allocByPayment.get(a.payment_id) ?? 0) + Number(a.amount))
      const name = invoiceClient.get(a.invoice_id)
      if (name && !clientByPayment.has(a.payment_id)) clientByPayment.set(a.payment_id, name)
    }
  }
  return (payments ?? []).map((p) => {
    const allocated = allocByPayment.get(p.id) ?? 0
    const gross = Number(p.amount)
    return {
      id: p.id,
      paid_on: p.paid_on,
      method: p.method,
      reference: p.reference,
      currency: p.currency,
      amount: gross,
      allocated,
      unallocated: Math.max(gross - allocated, 0),
      client_name: clientByPayment.get(p.id) ?? null,
    }
  })
}

export async function fetchFirmBirProfile(firmId: string): Promise<FirmBirProfile> {
  const { data, error } = await supabase.rpc('get_firm_bir_profile', { p_firm_id: firmId })
  if (error) throw error
  return birProfileSchema.parse(data)
}

export async function upsertFirmBirProfile(
  firmId: string,
  profile: Omit<FirmBirProfile, 'firm_id' | 'is_seeded'>,
) {
  const { error } = await supabase.rpc('upsert_firm_bir_profile', {
    p_firm_id: firmId,
    p_registered_name: profile.registered_name,
    p_trade_name: profile.trade_name,
    p_tin: profile.tin,
    p_branch_code: profile.branch_code,
    p_rdo: profile.rdo,
    p_vat_status: profile.vat_status,
    p_registered_address: profile.registered_address,
    p_invoice_series_prefix: profile.invoice_series_prefix,
    p_invoice_next_number: profile.invoice_next_number,
    p_percentage_tax_rate: profile.percentage_tax_rate,
    p_compliance_notes: profile.compliance_notes ?? undefined,
  })
  if (error) throw error
}

export async function fetchFirmBirTaxSummary(firmId: string, currency?: string): Promise<FirmBirTaxSummary> {
  const { data, error } = await supabase.rpc('get_firm_bir_tax_summary', {
    p_firm_id: firmId,
    p_currency: currency ?? undefined,
  })
  if (error) throw error
  return taxSummarySchema.parse(data)
}

export async function fetchFirmReceivablesSummary(
  firmId: string,
  currency?: string,
): Promise<FirmReceivablesSummary> {
  const { data, error } = await supabase.rpc('get_firm_receivables_summary', {
    p_firm_id: firmId,
    p_currency: currency ?? undefined,
  })
  if (error) throw error
  return receivablesSchema.parse(data)
}