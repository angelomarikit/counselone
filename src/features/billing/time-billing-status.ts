/** Derived time-entry billing lifecycle (not a separate DB column). */

export type TimeBillingStatusKey = 'non_billable' | 'unbilled' | 'included' | 'billed' | 'paid'

export const TIME_BILLING_STATUS_LABEL: Record<TimeBillingStatusKey, string> = {
  non_billable: 'Non-billable',
  unbilled: 'Unbilled',
  included: 'Included in draft billing',
  billed: 'Billed',
  paid: 'Paid',
}

const DRAFT_LIKE = new Set(['draft', 'pending', 'pending_payment'])
const PAID_LIKE = new Set(['paid', 'statement_paid'])

export function timeBillingStatus(input: {
  billable: boolean
  invoice_line_id: string | null
  invoice_status?: string | null
}): TimeBillingStatusKey {
  if (!input.billable) return 'non_billable'
  if (!input.invoice_line_id) return 'unbilled'
  const st = (input.invoice_status ?? '').toLowerCase()
  if (PAID_LIKE.has(st)) return 'paid'
  if (DRAFT_LIKE.has(st) || !st) return 'included'
  return 'billed'
}

export function timeBillingStatusLabel(input: Parameters<typeof timeBillingStatus>[0]): string {
  return TIME_BILLING_STATUS_LABEL[timeBillingStatus(input)]
}