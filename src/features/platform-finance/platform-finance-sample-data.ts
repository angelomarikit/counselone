/** Phase 1 — CounselOne platform (SaaS operator) financial preview data only. */

export const PLATFORM_FINANCE_NOTICE =
  'Platform operator financials for CounselOne subscription revenue and operating expenses only. Law firm client billing records are excluded from these metrics and tax working papers.'

export const PLATFORM_KPIS = [
  { id: 'mrr', label: 'Monthly recurring revenue (MRR)', value: 428500, trend: '+6.2%' },
  { id: 'arr', label: 'Annual recurring revenue (ARR)', value: 5142000, trend: '+6.2%' },
  { id: 'revenue', label: 'Total platform revenue', value: 6128000, trend: 'YTD' },
  { id: 'collected', label: 'Total collected payments', value: 5892000, trend: '+4.1%' },
  { id: 'outstanding', label: 'Outstanding subscription payments', value: 186400, trend: '—' },
  { id: 'overdue', label: 'Overdue subscription payments', value: 62400, trend: '+2' },
  { id: 'paid', label: 'Active paid subscriptions', value: 38, trend: 'accounts' },
  { id: 'trials', label: 'Active free trial accounts', value: 12, trend: 'accounts' },
  { id: 'expiring', label: 'Expiring free trials (7 days)', value: 4, trend: 'accounts' },
  { id: 'conversion', label: 'Trial-to-paid conversion', value: 0, trend: '41% (sample)' },
  { id: 'cancels', label: 'Subscription cancellations', value: 3, trend: 'This month' },
  { id: 'opex', label: 'Platform operating expenses', value: 1248000, trend: 'YTD' },
  { id: 'tax', label: 'Estimated tax liabilities', value: 382400, trend: 'Preview' },
] as const

export const PLATFORM_RECENT_PAYMENTS = [
  { id: '1', date: '2026-11-27', firm: 'Reyes & Partners LLP', ref: 'PAY-2026-1182', amount: 14900, method: 'Bank transfer' },
  { id: '2', date: '2026-11-26', firm: 'Cebu Corporate Counsel', ref: 'PAY-2026-1180', amount: 8900, method: 'GCash' },
  { id: '3', date: '2026-11-25', firm: 'Northgate Legal Office', ref: 'PAY-2026-1176', amount: 24900, method: 'Card' },
] as const

export const PLATFORM_RENEWALS = [
  { id: '1', firm: 'Meridian Law Group', plan: 'Professional', renews: '2026-12-02', amount: 14900 },
  { id: '2', firm: 'Tan Litigation Desk', plan: 'Practice', renews: '2026-12-05', amount: 1490 },
] as const

export const COUNSELONE_OPERATOR_BIR_PROFILE = {
  registeredName: 'CounselOne Philippines Inc.',
  tradeName: 'CounselOne',
  tin: '000-123-456-00000',
  branchCode: '00000',
  rdo: '049 — North Makati',
  address: 'Unit 1205, Sample Tower, Makati City',
  classification: 'VAT-registered (sample)',
  vatStatus: 'VAT taxpayer',
  readiness: 'Operator registration profile — verify before production invoice issuance',
}