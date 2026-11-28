import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { FinanceDataTable } from '@/features/finance/components/finance-data-table'
import { FinanceFiltersBar } from '@/features/finance/components/finance-filters-bar'
import { FinanceInvoicePreview } from '@/features/finance/panels/finance-invoice-preview'
import { FinanceSampleBanner } from '@/features/finance/components/finance-sample-banner'
import { FinanceSectionTabs } from '@/features/finance/components/finance-section-tabs'
import { SAMPLE_INVOICES } from '@/features/finance/finance-sample-data'
import { formatMoney } from '@/lib/money'

const TABS = [
  { id: 'generate', label: 'Generate Invoice' },
  { id: 'register', label: 'Invoice Register' },
  { id: 'settings', label: 'Invoice Settings' },
  { id: 'drafts', label: 'Draft Invoices' },
  { id: 'issued', label: 'Issued' },
  { id: 'partial', label: 'Partially Paid' },
  { id: 'paid', label: 'Paid' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'void', label: 'Voided' },
  { id: 'credit', label: 'Credit Adjustments' },
]

const STATUS_CLASS: Record<string, string> = {
  draft: 'border-warning/40 bg-warning/10',
  issued: 'border-border',
  partially_paid: 'border-warning/40 bg-warning/10',
  overdue: 'border-error/40 bg-error/10 text-error',
  paid: 'border-success/40 bg-success/10',
}

export function FinanceInvoicesPanel() {
  const [tab, setTab] = useState('register')

  return (
    <>
      <FinanceSampleBanner />
      <FinanceSectionTabs tabs={TABS} active={tab} onChange={setTab} />
      <FinanceFiltersBar />
      <div className="mb-6 flex flex-wrap gap-2">
        <Button type="button" variant="primary" disabled>
          Generate invoice (Phase 1)
        </Button>
        <Button type="button" variant="ghost">
          PDF export
        </Button>
        <Button type="button" variant="ghost">
          Email to client
        </Button>
        <Button type="button" variant="ghost">
          Client portal delivery
        </Button>
      </div>
      <FinanceDataTable
        rows={SAMPLE_INVOICES.map((i) => ({ ...i, id: i.id }))}
        columns={[
          { key: 'number', header: 'Invoice #' },
          { key: 'client', header: 'Client' },
          { key: 'matter', header: 'Matter' },
          {
            key: 'status',
            header: 'Status',
            render: (r) => <Badge className={STATUS_CLASS[r.status] ?? ''}>{r.status.replace('_', ' ')}</Badge>,
          },
          { key: 'total', header: 'Total', align: 'right', render: (r) => formatMoney(r.total) },
          { key: 'balance', header: 'Balance', align: 'right', render: (r) => formatMoney(r.balance) },
          { key: 'due', header: 'Due date' },
        ]}
      />
      <div className="mt-10">
        <h2 className="mb-4 font-display text-lg font-semibold text-midnight-navy">A4 invoice preview</h2>
        <FinanceInvoicePreview draft={tab === 'drafts'} />
      </div>
    </>
  )
}