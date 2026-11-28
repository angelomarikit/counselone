/** Phase 1 — illustrative sample data only. Not production financial records. */

export const FINANCE_SAMPLE_NOTICE =
  'Sample data for your firm\'s own billing workspace (not CounselOne SaaS charges). Production records and BIR filings are not created in Phase 1.'

export const FINANCE_KPIS = [
  { id: 'invoiced', label: 'Total invoiced revenue', value: 2847500, trend: '+12.4%' },
  { id: 'collections', label: 'Total collections', value: 2312000, trend: '+8.1%' },
  { id: 'outstanding', label: 'Outstanding receivables', value: 535500, trend: '-3.2%' },
  { id: 'overdue', label: 'Overdue receivables', value: 198400, trend: '+1.1%' },
  { id: 'unbilled', label: 'Unbilled professional fees', value: 412800, trend: '—' },
  { id: 'expenses', label: 'Total expenses', value: 386200, trend: '+5.6%' },
  { id: 'retainers', label: 'Available retainer balances', value: 725000, trend: '—' },
  { id: 'tax', label: 'Estimated tax liabilities', value: 284300, trend: 'Preview' },
] as const

export const REVENUE_VS_COLLECTIONS = [
  { month: 'Jul', revenue: 320000, collections: 298000 },
  { month: 'Aug', revenue: 410000, collections: 385000 },
  { month: 'Sep', revenue: 380000, collections: 352000 },
  { month: 'Oct', revenue: 445000, collections: 401000 },
  { month: 'Nov', revenue: 512000, collections: 476000 },
  { month: 'Dec', revenue: 498000, collections: 462000 },
] as const

export const AR_AGING = [
  { bucket: 'Current', amount: 337100 },
  { bucket: '1–30 days', amount: 124500 },
  { bucket: '31–60 days', amount: 48600 },
  { bucket: '61–90 days', amount: 18200 },
  { bucket: '90+ days', amount: 6220 },
] as const

export const RECENT_TRANSACTIONS = [
  { id: '1', date: '2026-11-26', type: 'Collection', ref: 'OR-2026-0142', client: 'Meridian Holdings', amount: 185000 },
  { id: '2', date: '2026-11-25', type: 'Invoice issued', ref: 'INV-2026-0088', client: 'Cebu Logistics', amount: 92000 },
  { id: '3', date: '2026-11-24', type: 'Expense', ref: 'EXP-2026-0311', client: 'Tan & Associates', amount: -4500 },
  { id: '4', date: '2026-11-23', type: 'Retainer deposit', ref: 'RET-2026-0009', client: 'Northgate REIT', amount: 250000 },
] as const

export const SAMPLE_INVOICES = [
  { id: 'inv-1', number: 'INV-2026-0088', client: 'Cebu Logistics Corp.', matter: 'M-2026-0042', status: 'issued', total: 92000, balance: 92000, due: '2026-12-15' },
  { id: 'inv-2', number: 'INV-2026-0087', client: 'Meridian Holdings', matter: 'M-2026-0031', status: 'partially_paid', total: 185000, balance: 65000, due: '2026-12-01' },
  { id: 'inv-3', number: 'DRAFT-0091', client: 'Northgate REIT', matter: 'M-2026-0055', status: 'draft', total: 124500, balance: 124500, due: '—' },
  { id: 'inv-4', number: 'INV-2026-0080', client: 'Tan & Associates', matter: 'M-2026-0018', status: 'overdue', total: 38000, balance: 38000, due: '2026-11-10' },
] as const

export const BIR_PROFILE_SAMPLE = {
  registeredName: 'CounselOne Legal Services Inc.',
  tradeName: 'CounselOne',
  tin: '123-456-789-00000',
  branchCode: '00000',
  rdo: '039 — South Quezon City',
  address: '12F One Corporate Centre, Ortigas Center, Pasig City',
  classification: 'Non-VAT (sample)',
  vatStatus: 'Non-VAT taxpayer',
  readiness: 'Registration profile incomplete — Phase 1 preview only',
}

export const BIR_CALENDAR = [
  { id: '1', date: '2026-12-10', obligation: 'BIR Form 2551Q (Percentage Tax)', status: 'pending' },
  { id: '2', date: '2026-12-15', obligation: 'Expanded withholding tax remittance', status: 'pending' },
  { id: '3', date: '2026-11-28', obligation: 'Sales register review', status: 'reviewed' },
] as const

export const FINANCIAL_REPORTS = [
  'Sales report',
  'Collection report',
  'Revenue by client',
  'Revenue by matter',
  'Revenue by lawyer',
  'Accounts receivable aging',
  'Expense report',
  'Retainer balance report',
  'Client trust fund report',
  'Cash receipts journal',
  'Cash disbursements journal',
  'VAT summary',
  'Withholding tax summary',
  'Financial audit trail',
] as const