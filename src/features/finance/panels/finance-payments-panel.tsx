import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { FinanceDataTable } from '@/features/finance/components/finance-data-table'
import { FinanceFiltersBar } from '@/features/finance/components/finance-filters-bar'
import { FinanceSampleBanner } from '@/features/finance/components/finance-sample-banner'
import { FinanceSectionTabs } from '@/features/finance/components/finance-section-tabs'

const TABS = [
  { id: 'record', label: 'Record Payment' },
  { id: 'history', label: 'Payment History' },
  { id: 'recon', label: 'Payment Reconciliation' },
  { id: 'unallocated', label: 'Unallocated Payments' },
  { id: 'partial', label: 'Partial Payments' },
  { id: 'wht', label: 'Withholding Tax Credits' },
  { id: 'refunds', label: 'Refunds & Reversals' },
]

const SAMPLE_PAYMENTS = [
  { id: 'p1', date: '2026-11-26', method: 'Bank transfer', client: 'Meridian Holdings', gross: 185000, wht: 3700, allocated: 120000, balance: 65000 },
  { id: 'p2', date: '2026-11-20', method: 'GCash', client: 'Tan & Associates', gross: 20000, wht: 0, allocated: 20000, balance: 0 },
]

export function FinancePaymentsPanel({ suppressBanner = false }: { suppressBanner?: boolean }) {
  const [tab, setTab] = useState('history')

  return (
    <>
      {suppressBanner ? null : <FinanceSampleBanner />}
      <FinanceSectionTabs tabs={TABS} active={tab} onChange={setTab} />
      <FinanceFiltersBar />
      <p className="mb-4 text-sm text-muted">
        Payment methods supported: cash, bank transfer, check, GCash, Maya, cards, online payment, and authorized retainer
        application. Supplementary acknowledgments are separate from primary sales invoices.
      </p>
      <Button type="button" variant="primary" className="mb-6" disabled>
        Record payment (Phase 1)
      </Button>
      <FinanceDataTable
        rows={SAMPLE_PAYMENTS}
        columns={[
          { key: 'date', header: 'Date' },
          { key: 'method', header: 'Method' },
          { key: 'client', header: 'Client' },
          { key: 'gross', header: 'Cash received', align: 'right' },
          { key: 'wht', header: 'Withholding tax', align: 'right' },
          { key: 'allocated', header: 'Allocated', align: 'right' },
          { key: 'balance', header: 'Unallocated', align: 'right' },
        ]}
      />
    </>
  )
}