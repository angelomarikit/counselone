/** Display billing lifecycle for an expense (derived; not a separate DB column). */

export type ExpenseBillingStatusKey =
  | 'not_billable'
  | 'unbilled'
  | 'included'
  | 'billed'
  | 'paid'

export const EXPENSE_BILLING_STATUS_LABEL: Record<ExpenseBillingStatusKey, string> = {
  not_billable: 'Not billable',
  unbilled: 'Unbilled',
  included: 'Included in billing',
  billed: 'Billed',
  paid: 'Paid',
}

const DRAFT_LIKE_INVOICE_STATUSES = new Set(['draft', 'pending', 'pending_payment'])

export function expenseBillingStatus(input: {
  billable: boolean
  status: string
  invoice_line_id: string | null
  paid_on: string | null
  invoice_status?: string | null
}): ExpenseBillingStatusKey {
  if (input.paid_on) return 'paid'
  if (!input.billable) return 'not_billable'
  if (!input.invoice_line_id) {
    if (input.status === 'approved') return 'unbilled'
    return 'unbilled'
  }
  const invStatus = (input.invoice_status ?? '').toLowerCase()
  if (DRAFT_LIKE_INVOICE_STATUSES.has(invStatus) || !invStatus) return 'included'
  return 'billed'
}

export function expenseBillingStatusLabel(input: Parameters<typeof expenseBillingStatus>[0]): string {
  return EXPENSE_BILLING_STATUS_LABEL[expenseBillingStatus(input)]
}

export function expenseApprovalStatusLabel(status: string): string {
  switch (status) {
    case 'draft':
      return 'Draft'
    case 'submitted':
      return 'Pending'
    case 'approved':
      return 'Approved'
    case 'rejected':
      return 'Rejected'
    default:
      return status
  }
}