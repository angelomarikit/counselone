import { EXPENSE_APPROVAL_ROLE_CODES } from '@/config/roles'

/** Roles that may approve or reject submitted expenses (server also requires expense.approve on role_permissions). */
export const EXPENSE_REVIEW_ROLE_CODES = [
  'managing_partner',
  'firm_admin',
  'accounting_officer',
] as const

export function canReviewSubmittedExpenses(
  hasPermission: (code: string) => boolean,
  roleCodes: string[],
): boolean {
  if (hasPermission('expense.approve')) return true
  return roleCodes.some((code) => (EXPENSE_REVIEW_ROLE_CODES as readonly string[]).includes(code))
}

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