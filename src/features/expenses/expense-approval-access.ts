import { EXPENSE_APPROVAL_ROLE_CODES } from '@/config/roles'

export function canAccessExpenseApproval(roleCodes: string[]): boolean {
  return roleCodes.some((code) => (EXPENSE_APPROVAL_ROLE_CODES as readonly string[]).includes(code))
}