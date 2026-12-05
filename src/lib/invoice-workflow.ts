/** Billing statement (BS ref) → pending payment → statement paid → formal invoice (INV ref). */

export type BillingTransactionStatus =
  | 'draft'
  | 'pending_payment'
  | 'statement_paid'
  | 'issued'
  | 'partially_paid'
  | 'paid'
  | 'void'
  | 'pending'
  | string

export function isPendingPaymentStatus(status: string): boolean {
  return status === 'pending_payment' || status === 'pending'
}

export function isStatementPaidReadyForInvoice(status: string): boolean {
  return status === 'statement_paid'
}

export function isFormalInvoiceIssued(_status: string, invoiceNumber: string | null | undefined): boolean {
  return Boolean(invoiceNumber?.trim())
}

export function statusDisplayLabel(status: string): string {
  if (status === 'pending_payment' || status === 'pending') return 'Pending payment'
  if (status === 'statement_paid') return 'Paid (ready to invoice)'
  if (status === 'draft') return 'Draft'
  if (status === 'partially_paid') return 'Partially paid'
  if (status === 'issued') return 'Invoice issued'
  if (status === 'paid') return 'Paid'
  if (status === 'void') return 'Void'
  return status.replaceAll('_', ' ')
}

export function referenceDisplay(row: {
  status: string
  billing_statement_number?: string | null
  invoice_number?: string | null
}): string {
  const parts: string[] = []
  if (row.billing_statement_number) parts.push(row.billing_statement_number)
  if (row.invoice_number) parts.push(row.invoice_number)
  if (parts.length) return parts.join(' → ')
  if (row.status === 'draft') return 'Draft'
  return '—'
}