import { supabase } from '@/lib/supabase'
import { resolveBillingFxLockForInvoice } from '@/features/billing/billing-fx-lock'

export type BillingStatementIssueResult = {
  billing_statement_number?: string
  status?: string
  notification?: { skipped_email?: boolean; queued_email_count?: number; reason?: string }
  billing_fx_quote_currency?: string | null
  billing_fx_rate?: number | null
  billing_fx_locked_on?: string | null
}

function fxRpcPayload(lock: Awaited<ReturnType<typeof resolveBillingFxLockForInvoice>>) {
  if (!lock) {
    return {
      p_billing_fx_quote_currency: undefined,
      p_billing_fx_rate: undefined,
      p_billing_fx_locked_on: undefined,
    }
  }
  return {
    p_billing_fx_quote_currency: lock.quoteCurrency,
    p_billing_fx_rate: lock.rate,
    p_billing_fx_locked_on: lock.lockedOn,
  }
}

export async function issueBillingStatement(
  firmId: string,
  invoiceId: string,
  dueDate?: string | null,
  options?: { notifyClient?: boolean; recipientContactIds?: string[] },
) {
  const lockedOn = new Date().toISOString().slice(0, 10)
  const fxLock = await resolveBillingFxLockForInvoice(firmId, invoiceId, lockedOn)
  const { data, error } = await supabase.rpc('issue_billing_statement', {
    p_firm_id: firmId,
    p_invoice_id: invoiceId,
    p_due_date: dueDate ?? null,
    p_notify_client: options?.notifyClient ?? true,
    p_recipient_contact_ids: options?.recipientContactIds?.length ? options.recipientContactIds : null,
    ...fxRpcPayload(fxLock),
  })
  if (error) throw error
  return data as BillingStatementIssueResult
}

export type MarkBillingStatementPaidResult = {
  status?: string
  billing_statement_number?: string
  invoice?: {
    invoice_number?: string
    notification?: { skipped_email?: boolean; queued_email_count?: number }
    already_issued?: boolean
  }
}

export async function markBillingStatementPaid(
  firmId: string,
  invoiceId: string,
  options?: {
    autoIssueInvoice?: boolean
    notifyClient?: boolean
    recipientContactIds?: string[]
  },
) {
  const { data, error } = await supabase.rpc('mark_billing_statement_paid', {
    p_firm_id: firmId,
    p_invoice_id: invoiceId,
    p_auto_issue_invoice: options?.autoIssueInvoice ?? true,
    p_notify_client: options?.notifyClient ?? true,
    p_recipient_contact_ids: options?.recipientContactIds?.length ? options.recipientContactIds : null,
  })
  if (error) throw error
  return data as MarkBillingStatementPaidResult
}

export async function retrofitLegacyBillingStatement(firmId: string, invoiceId: string) {
  const { data, error } = await supabase.rpc('retrofit_legacy_billing_statement', {
    p_firm_id: firmId,
    p_invoice_id: invoiceId,
  })
  if (error) throw error
  return data as { billing_statement_number?: string; status?: string }
}

/** Assign BILL/BS ref when missing (legacy INV-only, or pending rows without a number). */
export async function ensureBillingStatementNumber(firmId: string, invoiceId: string) {
  const lockedOn = new Date().toISOString().slice(0, 10)
  const fxLock = await resolveBillingFxLockForInvoice(firmId, invoiceId, lockedOn)
  const { data, error } = await supabase.rpc('ensure_billing_statement_number', {
    p_firm_id: firmId,
    p_invoice_id: invoiceId,
    ...fxRpcPayload(fxLock),
  })
  if (error) throw error
  return data as { billing_statement_number?: string; status?: string }
}