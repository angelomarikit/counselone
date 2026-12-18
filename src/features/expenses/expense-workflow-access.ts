import { EXPENSE_APPROVAL_ROLE_CODES } from '@/config/roles'

/** Mirrors server `expense_auto_approve_on_create` for the current user. */
export function canAutoApproveExpensesOnCreate(roleCodes: string[], activeMemberCount: number): boolean {
  if (activeMemberCount === 1) return true
  return roleCodes.some((code) => (EXPENSE_APPROVAL_ROLE_CODES as readonly string[]).includes(code))
}

const DELETABLE_EXPENSE_STATUSES = new Set(['draft', 'submitted', 'approved', 'rejected'])

export function canDeleteExpenseRow(input: {
  status: string
  invoiceLineId: string | null
}): boolean {
  if (input.invoiceLineId) return false
  return DELETABLE_EXPENSE_STATUSES.has(input.status)
}