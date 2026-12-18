/** Roles that may open the firm expense approval queue (not accounting_officer). */
export const EXPENSE_APPROVAL_ROLE_CODES = ['managing_partner', 'firm_admin'] as const

export const INVITABLE_ROLE_CODES = [
  'managing_partner',
  'firm_admin',
  'lawyer',
  'paralegal',
  'legal_secretary',
  'accounting_officer',
] as const

export type InvitableRoleCode = (typeof INVITABLE_ROLE_CODES)[number]

const ROLE_LABELS: Record<string, string> = {
  managing_partner: 'Managing Partner / Firm Owner',
  firm_admin: 'Firm Administrator',
  accounting_officer: 'Accounting Officer',
  lawyer: 'Lawyer / Attorney',
  paralegal: 'Paralegal',
  legal_secretary: 'Legal Secretary',
}

export function formatFirmRoleLabel(code: string): string {
  return ROLE_LABELS[code] ?? code.replaceAll('_', ' ')
}